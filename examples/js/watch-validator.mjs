// Watch one validator and print a line when its state, blocks or version change.
// Uses ETag / If-None-Match, so unchanged polls cost almost nothing. Node 18+.
// Run: node watch-validator.mjs <address>
const BASE = "https://flop.trackingport.com";
const address = process.argv[2];
if (!address) { console.error("usage: node watch-validator.mjs <address>"); process.exit(1); }

let etag = null, last = null;
for (;;) {
  try {
    const res = await fetch(`${BASE}/api/v1/validators/${address}`, { headers: etag ? { "if-none-match": etag } : {} });
    if (res.status === 200) {
      etag = res.headers.get("etag");
      const { generatedAt, data: v } = await res.json();
      const now = `${v.state} blocks=${v.blocks} of-expected=${v.share == null ? "?" : Math.round(v.share * 100) + "%"} version=${v.version ?? "unknown"}`;
      if (now !== last) console.log(`${generatedAt}  ${now}`);
      last = now;
    } else if (res.status !== 304) {
      console.log(`${new Date().toISOString()}  HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
    }
  } catch (e) {
    console.log(`${new Date().toISOString()}  ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 5 * 60 * 1000)); // the snapshot changes about every 5 minutes
}
