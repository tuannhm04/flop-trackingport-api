# TrackingPort API for FLOP Testnet (unofficial)

Free, read-only JSON about FLOP Testnet miners, validators and vouchers, served by [flop.trackingport.com](https://flop.trackingport.com). No key or sign-up.

TrackingPort is an independent community site. It is not run by or affiliated with FLOP Labs. Testnet FLOP has no value.

- Docs: <https://flop.trackingport.com/developers>
- API reference, with a form to try each route: <https://flop.trackingport.com/developers/reference>
- OpenAPI 3.1: <https://flop.trackingport.com/api/openapi.json> (a copy is in [`openapi.json`](openapi.json))
- Questions and listing requests: [flop-labs/network#1884](https://github.com/flop-labs/network/issues/1884)

## Quick start

```sh
# Validators that held a producer seat, most blocks first
curl -s 'https://flop.trackingport.com/api/v1/validators?inSet=true&sort=blocks-desc&limit=10'

# One validator
curl -s 'https://flop.trackingport.com/api/v1/validators/5CoLzufJLSabdjsPJn7pCSuWRr3gj3kFGQrNYjYskv6SUpYF'

# Live miners whose endpoint passed the signed check
curl -s --compressed 'https://flop.trackingport.com/api/v1/miners?view=live&verification=verified&limit=20'
```

## Routes

| Route | What it returns |
| --- | --- |
| `GET /api/v1/miners` | Miners and their session endpoints. Filters: `view`, `model`, `operator`, `verification`, `offer`, `capacity`, `maxMinEscrow`. Paged with `limit` (1–100) and `cursor`. |
| `GET /api/v1/miners/{address}` | One miner account: activity, every known endpoint, terms, capacity. |
| `GET /api/v1/miners/{address}/offers` | The signed-offer summary for one miner. |
| `GET /api/v1/operators` | Miners grouped by operator (names are self-reported). |
| `GET /api/v1/validators` | Validators. Filters: `state`, `version`, `inSet`, `activeSet`, `jailed`. `sort` by `state`, `version`, `blocks`, `share`, `balance` or `stake`. Paged with `limit` (1–500) and `cursor`. |
| `GET /api/v1/validators/{address}` | One validator. |
| `GET /api/v1/validators/balances` | Free, reserved and frozen balance of every validator. |
| `GET /api/vouchers` | Testnet voucher streams toward the genesis airdrop (beta). |

## Things to know

- Amounts are integer strings in planck, 18 decimals: `"480000000000000000"` is 0.48 FLOP. Parse them as big integers.
- Times are UTC, ISO 8601. Each answer says when its inputs were read (`generatedAt`, `liveAt`, `proofAt`, `balanceAt`, `versionsAt`). `stale: true` means a source is behind.
- Validator data is read by TrackingPort's own node about every 5 minutes, over the last 600 blocks. `share` is blocks produced divided by blocks expected: `1` is as expected, `1.12` is 112%.
- Miner pages come from a snapshot rebuilt about every 20 minutes. If `generatedAt` changes while you page, start again from the first page.
- Answers are cached for 60 seconds. `/api/v1/miners/{address}`, its `/offers`, `/api/v1/validators` and `/api/v1/validators/{address}` send an `ETag`: send it back as `If-None-Match` and an unchanged answer is a `304`.
- Unknown parameters are refused with `400`, so don't add cache-busting parameters.
- Cross-origin `GET` and `HEAD` are allowed, so a web page can call the API directly.
- Python's built-in `urllib` must send its own `User-Agent`: the default `Python-urllib/3.x` is refused by the site's firewall. `requests` and `httpx` work as they are.
- A miner's `terms.signedOffer` is the last offer seen, not a quote. Fetch and verify the signed offer from the miner before funding a channel.
- Missing observations are `null` or `"unknown"`, never a made-up zero.

## Examples

Each runs as is, with no API key.

| File | What it does |
| --- | --- |
| [`examples/js/validators.mjs`](examples/js/validators.mjs) | Top block producers, and one validator's row (Node 18+) |
| [`examples/js/miners.mjs`](examples/js/miners.mjs) | Every verified live miner for a model, across all pages |
| [`examples/js/watch-validator.mjs`](examples/js/watch-validator.mjs) | Prints a line when a validator's state, blocks or version change, using `ETag` |
| [`examples/python/validators.py`](examples/python/validators.py) | Validators by state and version, standard library only |
| [`examples/python/miners.py`](examples/python/miners.py) | Verified miners with a signed offer, cheapest first (`pip install requests`) |

```sh
node examples/js/validators.mjs 5CoLzufJLSabdjsPJn7pCSuWRr3gj3kFGQrNYjYskv6SUpYF
python examples/python/validators.py
```

The OpenAPI file also works with Postman, Swagger UI and client generators such as `openapi-generator`.

## Changes

The API is versioned in the path (`/api/v1/...`). Fields may be added without notice; a field won't be removed or change meaning within `v1`. `/api/vouchers` is beta and can still change.

## License

The examples and the OpenAPI file in this repository are MIT licensed. See [LICENSE](LICENSE).
