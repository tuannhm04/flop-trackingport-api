// Top block producers in the current window, and one validator's row.
// Node 18+ (built-in fetch). Run: node validators.mjs [address]
const BASE = "https://flop.trackingport.com";

async function get(path) {
  const res = await fetch(BASE + path, { headers: { accept: "application/json" } });
  const body = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${body.error || ""}`);
  return body;
}

const flop = (planck) => (planck == null ? "?" : (Number(BigInt(planck) / 10n ** 14n) / 1e4).toFixed(4));

const top = await get("/api/v1/validators?inSet=true&sort=blocks-desc&limit=10");
console.log(`Snapshot ${top.generatedAt}, head #${top.head}, ${top.total} validators with a producer seat${top.stale ? " (stale)" : ""}`);
for (const v of top.data) {
  console.log(`${v.address.slice(0, 8)}…  ${String(v.blocks).padStart(3)} blocks  ${v.share == null ? "  ?" : String(Math.round(v.share * 100)).padStart(4)}% of expected  ${v.version ?? "unknown"}  ${flop(v.balance)} FLOP`);
}

const address = process.argv[2];
if (address) {
  try {
    const one = await get(`/api/v1/validators/${address}`);
    console.log("\n" + JSON.stringify(one.data, null, 2));
  } catch (e) {
    console.log(`\n${address}: ${e.message}`);
  }
}
