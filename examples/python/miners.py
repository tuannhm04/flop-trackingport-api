"""Verified miners with a published signed offer, cheapest first. Uses `requests` (pip install requests).

Run: python miners.py
"""
import requests

BASE = "https://flop.trackingport.com"
s = requests.Session()

rows, cursor, generated = [], None, None
while True:
    params = {"view": "directory", "verification": "verified", "offer": "published", "limit": 100}
    if cursor:
        params["cursor"] = cursor
    r = s.get(BASE + "/api/v1/miners", params=params, timeout=30)
    r.raise_for_status()
    page = r.json()
    if generated and page["generatedAt"] != generated:  # the snapshot changed while paging: start again
        rows, cursor, generated = [], None, None
        continue
    generated = page["generatedAt"]
    rows += page["data"]
    cursor = page["nextCursor"]
    if not cursor:
        break


def min_escrow(m):
    offer = (m.get("terms") or {}).get("signedOffer") or {}
    return int(offer["minEscrow"]) if offer.get("minEscrow") else None


priced = sorted((m for m in rows if min_escrow(m) is not None), key=min_escrow)
print("%d verified miners with a signed offer (snapshot %s)" % (len(priced), generated))
if not priced:
    print("No signed offer seen right now. The official offer feed may be down: see terms.signedOfferStatus.")
for m in priced[:15]:
    print("%s…  %-18s min escrow %.4f FLOP  %s" % (m["address"][:8], m.get("advertisedModel") or "?", min_escrow(m) / 10**18, m["endpoint"]))
print("An offer is not a quote: fetch and verify the signed offer from the miner before funding a channel.")
