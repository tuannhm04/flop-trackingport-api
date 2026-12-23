// One miner to use now and up to two spares.
// Node 18+. Run: node pick.mjs [mode] [model] [max FLOP], e.g. node pick.mjs cheap qwen/qwen3-8b 3.5
const BASE = "https://flop.trackingport.com";
const [mode = "cheap-strong", model, max] = process.argv.slice(2);

const q = new URLSearchParams({ mode });
if (model) q.set("model", model);
if (max) q.set("max", max);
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
    console.log(`${i ? "spare" : "use  "}  ${m.address.slice(0, 8)}…  ${m.model ?? "?"}  ${price}  accepted ${m.direct6h ? `${m.direct6h.accepted}/${m.direct6h.opened}` : "unknown"} in 6h  settled ${m.successRate24h}% of ${m.opened24h} in 24h  ${m.endpoint}`);
  }
  console.log("Verify the endpoint's signed info proof and its price before you sign. Ask again before each new session.");
}
