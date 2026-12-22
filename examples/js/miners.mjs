// Verified live miners for a model, walking every page.
// Node 18+. Run: node miners.mjs [model], e.g. node miners.mjs qwen/qwen3-8b
const BASE = "https://flop.trackingport.com";
const model = process.argv[2] || "";

let cursor = null, generatedAt = null;
const rows = [];
for (;;) {
  const q = new URLSearchParams({ view: "live", verification: "verified", limit: "100" });
  if (model) q.set("model", model);
  if (cursor) q.set("cursor", cursor);
  const res = await fetch(`${BASE}/api/v1/miners?${q}`);
  const page = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${page.error}`);
  // Pages come from one snapshot. If it changed while we were paging, start again.
  if (generatedAt && page.generatedAt !== generatedAt) { rows.length = 0; cursor = null; generatedAt = null; continue; }
  generatedAt = page.generatedAt;
  rows.push(...page.data);
  cursor = page.nextCursor;
  if (!cursor) break;
}

console.log(`${rows.length} verified live miners${model ? " serving " + model : ""} (snapshot ${generatedAt})`);
for (const m of rows.slice(0, 20)) {
  const a = m.activity || {};
  console.log(`${m.address.slice(0, 8)}…  ${m.advertisedModel ?? "?"}  settled 24h: ${a.settled24h ?? 0}  ${m.endpoint}`);
}
