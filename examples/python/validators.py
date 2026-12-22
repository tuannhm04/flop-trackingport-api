"""Validators by state and node version, standard library only. Python 3.8+.

Run: python validators.py [address]
"""
import collections
import json
import sys
import urllib.error
import urllib.request

BASE = "https://flop.trackingport.com"
# Send your own User-Agent. Python's default ("Python-urllib/3.x") is refused by the site's firewall.
HEADERS = {"User-Agent": "my-flop-tool/1.0", "Accept": "application/json"}


def get(path):
    req = urllib.request.Request(BASE + path, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit("%s: HTTP %d %s" % (path, e.code, e.read().decode()[:200]))


rows, cursor, generated = [], None, None
while True:
    page = get("/api/v1/validators?limit=500" + ("&cursor=" + cursor if cursor else ""))
    if generated and page["generatedAt"] != generated:  # the snapshot changed while paging: start again
        rows, cursor, generated = [], None, None
        continue
    generated = page["generatedAt"]
    rows += page["data"]
    cursor = page["nextCursor"]
    if not cursor:
        break

print("Snapshot %s, head #%s, %d validators%s" % (page["generatedAt"], page["head"], page["total"], " (stale)" if page["stale"] else ""))
print("By state:  ", dict(collections.Counter(v["state"] for v in rows)))
print("By version:", dict(collections.Counter(v["version"] or "unknown" for v in rows).most_common(5)))

if len(sys.argv) > 1:
    v = get("/api/v1/validators/" + sys.argv[1])["data"]
    free = int(v["balance"]) / 10**18 if v["balance"] is not None else None
    share = "?" if v["share"] is None else "%d%%" % round(v["share"] * 100)  # share is a ratio: 1.0 = as expected
    print("\n%s: %s, %s blocks (%s of expected), version %s, balance %s FLOP"
          % (v["address"], v["state"], v["blocks"], share, v["version"] or "unknown", "?" if free is None else "%.4f" % free))
