// One miner to use now and up to two spares.
// Asks each miner if it is ready before you would pay. That is free and opens no session.
// Node 18+. Run: node pick.mjs [mode] [model] [max FLOP], e.g. node pick.mjs cheap qwen/qwen3-8b 3.5
import { randomBytes } from "node:crypto";

const BASE = "https://flop.trackingport.com";
const [mode = "cheap-strong", model, max] = process.argv.slice(2);

const q = new URLSearchParams({ mode });
if (model) q.set("model", model);
if (max) q.set("max", max);

/** true or false as the miner says it, null when it does not answer the question. */
async function isReady(endpoint) {
  try {
    const challenge = randomBytes(32).toString("hex");
    const res = await fetch(`${endpoint}/session/info-proof`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ challenge, version: 2 }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? (await res.json()).ready ?? null : null;
  } catch {
    return null;
  }
}

const res = await fetch(`${BASE}/api/v1/pick?${q}`);
const pick = await res.json();
if (!res.ok) throw new Error(`${res.status} ${pick.error}`);

// "miner" is null when nobody fits. "reason" says why: don't fall back to an old answer.
if (!pick.miner) {
  console.log(`No miner fits: ${pick.reason}`);
} else {
  console.log(`List from ${pick.generatedAt} (${pick.ageSeconds} s old)${pick.stale ? " (stale)" : ""}`);
  for (const [i, m] of [pick.miner, ...pick.backups].entries()) {
    const price = m.minEscrowFlop == null ? "price unknown" : `min escrow ${m.minEscrowFlop} FLOP (${m.minEscrowSource})`;
    console.log(`${i ? "spare" : "use  "}  ${m.address.slice(0, 8)}…  ${m.model ?? "?"}  ${price}  accepted ${m.direct6h ? `${m.direct6h.accepted}/${m.direct6h.opened}` : "unknown"} in 6h  settled ${m.successRate24h}% of ${m.opened24h} in 24h  ready now: ${(await isReady(m.endpoint)) ?? "unknown"}  ${m.endpoint}`);
  }
  console.log("Verify the endpoint's signed info proof and its price before you sign. Ask again before each new session.");
}
