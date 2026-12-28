#!/usr/bin/env node
// flop-tp: read FLOP Testnet miners and validators from the command line. Read-only, unofficial.
import { parseArgs } from "node:util";
import { ApiError, VERSION, createClient, currentOffer, formatFlop } from "./index.mjs";

const HELP = `flop-tp ${VERSION}: FLOP Testnet miners from flop.trackingport.com (unofficial, read-only)

  flop-tp [pick]             one miner to use now and up to two spares, chosen by your rules

Rules
  --mode <mode>    cheap          among the lowest prices, the most reliable
                   cheap-strong   largest model within --max, then price (default)
                   fast           most compute for the size of the model
                   fast-strong    largest model within --max, then most compute
  --model <id>     only this model, for example qwen/qwen3-14b
  --max <FLOP>     highest minimum escrow; pick follows current prices without it
  --rate <1-100>   lowest percent of sessions accepted in 6 h, or settled in 24 h
                   when too few were seen, default 85
  --settled <n>    lowest number of sessions settled in 24 h, default 0
  --opening <how>  accept (default): the miner has to accept; offer: you open with an offer it signed

Lists and details
  flop-tp ready              miners that pass every check now (often none)
  flop-tp usable             miners with a current signed offer and free room
  flop-tp cheapest           both lists, lowest minimum escrow first
  flop-tp miner <address>    one miner
  flop-tp models             models on Testnet
  flop-tp validator <address>
  flop-tp stats              totals
  --model and --max also work with ready, usable and cheapest
  --limit <n>      rows to show, default 20

  --json           print JSON instead of a table
  --help, --version

Exit codes: 0 found, 1 the request failed, 2 wrong use, 3 nothing matches.
Before you fund a session, check the miner's signed proof and offer yourself.`;

const REASONS = {
  "no-working-miner": "no miner settled a session in the last readings",
  "no-miner-for-model": "nobody serves this model right now",
  "no-miner-within-max": "every fitting miner asks more than --max",
  "no-miner-at-rate": "nobody reaches --rate, over the day or in the latest sessions",
  "all-overloaded": "every fitting miner is overloaded, try again in a few minutes",
  "too-few-sessions": "nobody reaches --settled",
  "no-speed-figures": "no compute figures for the fitting miners, try --mode cheap"
};

class Usage extends Error {}
const TAKES = { ready: ["model", "max", "limit"], usable: ["model", "max", "limit"], cheapest: ["model", "max", "limit"], pick: ["model", "max", "mode", "rate", "settled", "opening"], miner: [], models: ["limit"], validator: [], stats: [] };
// Names and addresses of endpoints come from strangers: no control characters may reach the terminal.
const clean = (x) => String(x ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, "").slice(0, 200);
const out = (text = "") => process.stdout.write(text + "\n");
// The same text inside JSON stays valid: such characters are written as \\uXXXX.
const json = (x) => out(JSON.stringify(x, null, 2).replace(/[\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")));
// "flop-tp usable | head -3" closes the pipe early: that is not an error.
process.stdout.on("error", (e) => { if (e.code === "EPIPE") process.exit(0); throw e; });
const count = (x) => (typeof x === "number" ? x.toLocaleString("en-US") : "unknown");
const table = (head, rows) => {
  const all = [head, ...rows.map((r) => r.map(clean))], wide = head.map((_, i) => Math.max(...all.map((r) => r[i].length)));
  for (const r of all) out(r.map((x, i) => (i === r.length - 1 ? x : x.padEnd(wide[i]))).join("  ").trimEnd());
};
const left = (until) => {
  const ms = Date.parse(until) - Date.now();
  return Number.isFinite(ms) ? (ms <= 0 ? "ended" : ms < 60_000 ? "<1 min" : Math.floor(ms / 60_000) + " min") : "unknown";
};
const price = (offer) => (offer?.minEscrow ? formatFlop(offer.minEscrow) ?? "unknown" : "unknown");
const settled = (a) => (a?.opened24h ? `${a.settled24h ?? 0}/${a.opened24h}` : "unknown");

function read(argv) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, allowPositionals: true, options: { model: { type: "string" }, max: { type: "string" }, limit: { type: "string" }, mode: { type: "string" }, rate: { type: "string" }, settled: { type: "string" }, opening: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" }, version: { type: "boolean", short: "v" } } });
  } catch (e) {
    throw new Usage(e.message.split("\n")[0]);
  }
  const { values, positionals: [command = "pick", address, ...more] } = parsed;
  if (values.help || values.version) return { values };
  if (!Object.hasOwn(TAKES, command)) throw new Usage("unknown command: " + clean(command));
  for (const name of ["model", "max", "limit", "mode", "rate", "settled", "opening"]) if (values[name] !== undefined && !TAKES[command].includes(name)) throw new Usage(`${command} does not take --${name}`);
  const wantsAddress = command === "miner" || command === "validator";
  if (more.length || (address !== undefined && !wantsAddress)) throw new Usage("too many arguments");
  if (wantsAddress && !address) throw new Usage(`${command} needs an address`);
  if (values.max !== undefined && !/^(?:0|[1-9]\d{0,8})(?:\.\d{1,18})?$/.test(values.max)) throw new Usage("--max is an amount in FLOP, for example 1.5");
  if (values.limit !== undefined && !/^[1-9]\d{0,3}$/.test(values.limit)) throw new Usage("--limit is a number from 1 to 9999");
  if (values.mode !== undefined && !["cheap", "cheap-strong", "fast", "fast-strong"].includes(values.mode)) throw new Usage("--mode is cheap, cheap-strong, fast or fast-strong");
  if (values.rate !== undefined && !/^(?:100|[1-9]\d?)$/.test(values.rate)) throw new Usage("--rate is a whole percent from 1 to 100");
  if (values.opening !== undefined && !["accept", "offer"].includes(values.opening)) throw new Usage("--opening is accept or offer");
  if (values.settled !== undefined && !/^(?:0|[1-9]\d{0,5})$/.test(values.settled)) throw new Usage("--settled is a whole number of sessions");
  return { command, address, values };
}

async function run({ command, address, values }, api) {
  const { model, max, mode, rate, settled: atLeast, opening, json: asJson } = values, limit = Number(values.limit ?? 20);
  if (command === "ready" || command === "usable" || command === "cheapest") {
    const list = await api[command]({ model, max }), rows = list.data.slice(0, limit);
    if (asJson) json({ ...list, total: list.data.length, data: rows });
    else if (!rows.length) out(command === "ready" ? "No miner is Ready right now. Try: flop-tp usable" : "No miner matches right now. Ask again in a few minutes.");
    else {
      table(["MIN ESCROW", "MODEL", "OFFER ENDS", "SETTLED 24H", "READY", "ADDRESS", "ENDPOINT"], rows.map((m) => {
        const offer = currentOffer(m, model);
        return [price(offer), offer?.model ?? "unknown", left(offer?.validUntil), settled(m.activity), m.ready === true ? "yes" : "no", m.address, m.endpoint ?? "unknown"];
      }));
      out(`\n${rows.length} of ${list.data.length}, read ${clean(list.generatedAt)}${list.stale ? ", out of date" : ""}. Minimum escrow in FLOP.`);
    }
    return rows.length ? 0 : 3;
  }
  if (command === "pick") {
    const p = await api.pick({ mode, model, max, rate, settled: atLeast, opening });
    const q = p.request ?? {}, rules = `Rules: ${clean(q.mode)}${q.model ? ", " + clean(q.model) : ""}, up to ${clean(q.maxFlop)} FLOP, at least ${clean(q.minSuccessRate)}% accepted or settled${q.minSettled24h ? `, at least ${clean(q.minSettled24h)} sessions settled` : ""}.`;
    if (asJson) json(p);
    else if (!p.miner) out("No miner fits: " + (Object.hasOwn(REASONS, p.reason) ? REASONS[p.reason] : clean(p.reason)) + "\n" + rules);
    else {
      table(["", "MIN ESCROW", "MODEL", "ACCEPTED 6H", "SETTLED 24H", "ADDRESS", "ENDPOINT"], [p.miner, ...p.backups].map((m, i) => [i ? "spare" : "use", m.minEscrowFlop ?? (m.likelyEscrowFlop ? "about " + m.likelyEscrowFlop : "unknown"), m.model ?? "unknown", m.direct6h?.opened ? `${m.direct6h.accepted}/${m.direct6h.opened}` : "unknown", `${m.successRate24h}% of ${m.opened24h}`, m.address, m.endpoint]));
      out(`\n${rules} Minimum escrow in FLOP.\nList is ${Math.round(p.ageSeconds / 60)} min old${p.stale ? ", out of date" : ""}. Ask again before each session.`);
      if (p.miner.minEscrowFlop == null) out("Careful: the price of the chosen miner is unknown, so it may be above your --max. Ask the miner first.");
    }
    return p.miner ? 0 : 3;
  }
  const answer = await (command === "miner" ? api.miner(address) : command === "validator" ? api.validator(address) : command === "models" ? api.models() : api.stats());
  if (asJson) return json(answer), 0;
  if (command === "models") {
    table(["MODEL", "MINERS LIVE", "ENDPOINTS LISTED", "OWNER PROVEN"], answer.data.slice(0, limit).map((m) => [m.id, count(m.activity?.liveMiners), count(m.advertised?.endpoints), count(m.advertised?.ownershipVerifiedEndpoints)]));
  } else if (command === "stats") {
    const { miners: m, validators: v, chain: c } = answer;
    table(["WHAT", "NOW"], [["Miners with sessions, 24 h", count(m?.live)], ["Miners ready", count(m?.ready)], ["Miners usable, not Ready", count(m?.usable)], ["Endpoints with a proven owner", count(m?.ownershipVerifiedEndpoints)], ["Validators", count(v?.setSize)], ["Block", count(c?.head)]]);
    out(`\nRead ${clean(answer.generatedAt)}${answer.stale ? ", part of it out of date" : ""}.`);
  } else json(answer);
  return 0;
}

try {
  const asked = read(process.argv.slice(2));
  if (asked.values.help) out(HELP);
  else if (asked.values.version) out(VERSION);
  else process.exitCode = await run(asked, createClient({ baseUrl: process.env.FLOP_TP_URL || undefined }));
} catch (e) {
  const usage = e instanceof Usage || e instanceof TypeError && /^not an SS58/.test(e.message);
  if (!usage && !(e instanceof ApiError)) throw e;
  process.stderr.write(`flop-tp: ${clean(e.message)}${usage ? "\nSee flop-tp --help" : e.retryAfter ? `. Try again in ${e.retryAfter} s` : ""}\n`);
  process.exitCode = usage ? 2 : 1;
}
