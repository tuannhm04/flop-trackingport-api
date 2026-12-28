# TrackingPort API for FLOP Testnet (unofficial)

Documents site v130, updated 2026-12-28. The site shows its own version at the bottom of each page.

Free, read-only JSON about FLOP Testnet miners, validators and vouchers, served by [flop.trackingport.com](https://flop.trackingport.com). No key or sign-up.

TrackingPort is an independent community site. It is not run by or affiliated with FLOP Labs. Testnet FLOP has no value.

- Docs: <https://flop.trackingport.com/developers>
- API reference, with a form to try each route: <https://flop.trackingport.com/developers/reference>
- OpenAPI 3.1: <https://flop.trackingport.com/api/openapi.json> (a copy is in [`openapi.json`](openapi.json))
- Short text for AI agents: <https://flop.trackingport.com/llms.txt>
- Questions and listing requests: [flop-labs/network#1884](https://github.com/flop-labs/network/issues/1884)

## Quick start

```sh
# Validators that held a producer seat, most blocks first
curl -s 'https://flop.trackingport.com/api/v1/validators?inSet=true&sort=blocks-desc&limit=10'

# One validator
curl -s 'https://flop.trackingport.com/api/v1/validators/5CoLzufJLSabdjsPJn7pCSuWRr3gj3kFGQrNYjYskv6SUpYF'

# Live miners whose endpoint passed the signed check
curl -s --compressed 'https://flop.trackingport.com/api/v1/miners?view=live&verification=verified&limit=20'

# Miners with a usable signed offer and free capacity right now
curl -s --compressed 'https://flop.trackingport.com/api/v1/miners?view=usable&limit=20'

# One miner to use now, and up to two spares
curl -s 'https://flop.trackingport.com/api/v1/pick?mode=cheap&model=qwen/qwen3-8b'
```

## Command and client

A small read-only command and JavaScript client, in [`sdk/`](sdk). Node 18.3+, no dependencies, no key, no wallet. It never signs, pays or contacts a miner.

```sh
# One miner to use now and up to two spares, chosen by your rules
npx github:tuannhm04/flop-trackingport-api --mode cheap --max 1.5 --rate 90

# Miners with a current signed offer and free room, lowest minimum escrow first
npx github:tuannhm04/flop-trackingport-api cheapest --model qwen/qwen3-14b
```

The rules are `--mode`, `--model`, `--max`, `--rate`, `--settled` and `--opening`, the same as in [Pick a miner](#pick-a-miner). Other commands: `ready`, `usable`, `cheapest`, `miner`, `models`, `validator` and `stats`. Add `--json` for scripts, or `--help` for everything. Exit codes: 0 found, 1 the request failed, 2 wrong use, 3 nothing matches.

```sh
npm install github:tuannhm04/flop-trackingport-api
```

```js
import { createClient, currentOffer, formatFlop } from "flop-trackingport";

const api = createClient();
const { miner, backups, reason } = await api.pick({ mode: "cheap", max: 1.5, rate: 90 });
console.log(miner ? `${miner.address} ${miner.endpoint}` : reason);

const model = "qwen/qwen3-14b";
const { data } = await api.cheapest({ model });
for (const m of data.slice(0, 5)) console.log(formatFlop(currentOffer(m, model)?.minEscrow) ?? "unknown", m.endpoint);
```

The client keeps each answer for 60 seconds, as the API does, except `pick`, which is always asked again.

## Routes

| Route | What it returns |
| --- | --- |
| `GET /api/v1/miners` | Miners and their session endpoints. Filters: `view` (`directory`, `live`, `ready`, `usable`), `model`, `operator`, `verification`, `offer`, `capacity`, `maxMinEscrow`. Paged with `limit` (1–100) and `cursor`. A `total` of `null` means the number isn't known right now, for example while Ready miners are being checked again. |
| `GET /api/v1/miners/{address}` | One miner account: activity, every known endpoint, terms, capacity, and what the chain says about its hardware, stake and network tests. |
| `GET /api/v1/miners/{address}/offers` | The signed-offer summary for one miner. |
| `GET /api/v1/miners/{address}/health` | Beta. The last probe of each endpoint of one miner. It doesn't say whether the miner is ready now. |
| `GET /api/v1/pick` | Beta. One miner to use now and spares, two unless you ask for more. Parameters: `mode`, `model`, `max`, `rate`, `settled`, `opening`, `spares`, `among`. See [Pick a miner](#pick-a-miner). |
| `GET /api/v1/broker/miners.json` | Beta. A miner list that FLOP's broker can read: an array of `{model, miner, endpoint}`. Parameters: `model`, `max`, `limit`. See [Miners for your own broker](#miners-for-your-own-broker). |
| `GET /api/v1/models` | Beta. Models seen on Testnet, with the number of miners for each. |
| `GET /api/v1/operators` | Miners grouped by operator, most miners first (no name is verified). Text search with `q`. Paged with `limit` (1–100) and `cursor`. See [Operators](#operators). |
| `GET /api/v1/validators` | Validators. Filters: `state`, `version`, `inSet`, `activeSet`, `jailed`. `sort` by `state`, `version`, `blocks`, `share`, `balance` or `stake`. Paged with `limit` (1–500) and `cursor`. |
| `GET /api/v1/validators/{address}` | One validator, with the `location` of its declared endpoint. |
| `GET /api/v1/validators/balances` | Free, reserved and frozen balance of every validator. |
| `GET /api/vouchers` | Testnet voucher streams toward the genesis airdrop (beta). |
| `GET /api/v1/network/stats` | Beta. Testnet totals in four sections: miners, validators, vouchers and chain. |
| `GET /api/v1/network/history` | Beta. Miners, sessions and prices paid, one row per finished UTC day. Parameters: `days` (1–800, default 90), `model`. Session counts start on 2026-12-20, prices on 2026-12-23. |

## Pick a miner

`GET /api/v1/pick` chooses among miners that are working now.

A session opened without a signed offer waits until the miner accepts it, and some miners rarely do. `GET /api/miners` shows this per miner as `direct6h`: of the sessions opened that way over 6 hours, how many were decided (`opened`), accepted (`accepted`), ended after that (`ended`) and settled (`settled`). It also shows how long the miner took to accept: `timed` sessions, `within60s` of them within 60 seconds, and the middle time in seconds, `medianSec`. These three are missing when none was timed. The field is missing when nobody opened one: unknown, not zero.

A session opened with an offer the miner signed runs at once. Those are counted apart, as `offer6h`: how many were opened that way over 6 hours, at least 50 minutes ago (`opened`), and how many of them settled (`settled`). Say how you will open yours with `opening`: the chat uses `offer`.

Miners with a checked endpoint and an active registration but no session in 24 hours are apart, in `newMiners`. Neither this route nor Auto chooses them.

Auto in the [chat](https://flop.trackingport.com/chat) chooses the same way as this route with `opening=offer`:

- Overloaded miners, and miners that failed too many sessions lately, are left out.
- Miners are judged by sessions opened the way you will open yours.
- The price is the minimum the miner signs in its own offers, from the offer feed or from offers used on chain, whichever is newer (`offerEscrow` in `/api/miners`, kept for 6 hours). An operator's published price counts when it is higher. The exception is `opening=offer`: where a miner lately finished sessions for less than that list, you get the lower price, never below what it signed. Without either, it is the lowest amount often paid lately (`paidEscrow6h`). Failing that too, `/api/miners` may carry an estimate (`likelyEscrow`). A session opened with less than a miner asks is often refused, and the opening fee is lost.

| Parameter | Meaning |
| --- | --- |
| `mode` | `cheap`, `cheap-strong` (default), `fast` or `fast-strong`. "strong" takes the largest model within `max`; "fast" uses the compute the chain measured. |
| `model` | Only this model, e.g. `qwen/qwen3-14b`. Ids are in `/api/v1/models`. |
| `max` | Highest escrow in FLOP. Without it the limit follows current prices; the answer says which was used in `request.maxFlop`. |
| `rate` | Lowest success rate in percent, from the miner's recent sessions. Default 85. |
| `settled` | Lowest number of sessions settled in 24 hours. Default 0. |
| `opening` | `accept` (default): you open without a signed offer and the miner has to accept. `offer`: you open with an offer the miner signed. Look for a live one before you pay: about a third of these miners have none at a given moment. The price can be lower than on the operator's list and is only for a session opened with an offer: without one, ask again with `accept`. |
| `spares` | Most spare miners to name, 0 to 12. With more than two, some can be of the same operator. Default 2. |
| `among` | Choose only from these miner addresses, up to 100, with commas between them. |

```js
const res = await fetch("https://flop.trackingport.com/api/v1/pick?mode=cheap");
const { miner, reason, backups } = await res.json();
if (!miner) console.log("No miner fits:", reason);
else console.log(miner.endpoint, miner.model, miner.minEscrowFlop, "spares:", backups.length);
```

An answer from December 22, 2026, with `backups` and some fields left out:

```json
{
  "v": 1,
  "network": "testnet",
  "generatedAt": "2026-12-22T17:37:11.130Z",
  "ageSeconds": 461,
  "stale": false,
  "miner": {
    "address": "5Euw9SJ2a6B3LL7mFq1KyxfpdvYu6an6AvaXfJLbZ1mUUVfG",
    "endpoint": "https://flop-miner-03.romansoninvest.com",
    "model": "qwen/qwen3-8b",
    "minEscrow": "3322000000000000000",
    "minEscrowFlop": "3.322",
    "minEscrowSource": "paid-on-chain-6h",
    "successRate24h": 91,
    "opened24h": 159,
    "settled24h": 144
  },
  "reason": null
}
```

- `miner` is `null` when nobody fits, and `reason` says why, e.g. `no-miner-within-max`. Don't fall back to an old answer.
- Good miners are shared among callers, so two calls can differ.
- The strong modes prefer the largest model. `cheap-strong` takes a larger one only when it costs a little more. Ask again before each new session.
- Before you pay, ask the miner itself if it is ready. It is free: `POST {endpoint}/session/info-proof` with `{"challenge": "<64 random hex digits>", "version": 2}`. `"ready": false` means it cannot start a session now, so take the next spare. The chat does this before every payment.
- If your payment is not in a block after two minutes, it can still arrive: the official SDK stops waiting then, so look for the channel on chain before you pay again. When the network is busy, a small tip on the transaction usually shortens the wait. The tip only counts up to a point: among payments that reach it, the network takes the ones that expire first, so sign for a short life (32 or 64 blocks) instead of the default.
- If a session fails, use `backups` in order, or ask again.
- `minEscrowSource` is `signed-offer`, `operator-list` or `paid-on-chain-6h`.
- `minEscrow: null` means the price is unknown, not free. `likelyEscrowFlop` may then give an estimate, and `likelyEscrowSource` says from what: the miner's own mixed results (`paid-mixed`), its operator's other miners (`same-operator`) or its own offer of the last 48 hours (`older-offer`). The miner may refuse it.
- The figures describe the past and promise nothing. Verify the endpoint's signed info proof and the price before you sign.

## Miners for your own broker

The official FLOP broker image can refresh its miners from a directory. Give it this address:

```sh
-e GATEWAY_BROKER_DISCOVERY_SOURCE=https://flop.trackingport.com/api/v1/broker/miners.json
```

Every miner on the list signs offers, has been finishing its sessions lately and is not overloaded. Operators take turns in the order. Your broker still checks each one itself. Options: `model` for one model, `max` for the highest known price in FLOP, `limit` for each model (24, up to 50). With 503, keep the list you have.

## Operators

```sh
curl -s 'https://flop.trackingport.com/api/v1/operators?limit=1'
```

`total` is the number of matching groups and `minerTotal` the number of miner accounts in them. In each group:

| Field | Meaning |
| --- | --- |
| `name` | What the operator posted, or else the domain its miners answer on. `identity` is always `unverified`. |
| `grouping`, `postedBy` | `shared-public-poster`: posted by the same person or list, named in `postedBy`. `endpoint-domain`: same domain. `miner-account`: one miner on its own. |
| `minerCount`, `minerAddresses` | The miner accounts in the group. |
| `endpointCount` | Known endpoints. |
| `verifiedEndpointCount` | Endpoints that passed the latest check: they answered with the session key this miner uses on chain. It does not verify who the operator is. |

## Validators and vouchers

```sh
# Validators drawn to make blocks in the next session are the rows with "nextProducer": true
curl -s --compressed 'https://flop.trackingport.com/api/v1/validators?limit=500'

# Voucher streams, the current reward period and per-miner balances
curl -s --compressed 'https://flop.trackingport.com/api/vouchers'

# Only the totals
curl -s 'https://flop.trackingport.com/api/v1/network/stats'
```

- Validator rows: `producer` holds a producer seat this session, `nextProducer` in the next one, and `finalityMember` is in the committee that finalizes blocks. `null` means unknown.
- The validator list also has `committees` (with `nextSessionAt`) and `rewardPeriod` (with `blocksLeft` and an estimated `etaAt`).
- `location` has the `country`, `city`, `provider` and `asn` of the public endpoint a validator declared, or is `null`. It is an estimate by [DB-IP](https://db-ip.com) Lite (CC BY 4.0), and the machine that signs blocks may be somewhere else. The network address of a validator is never given.
- There can be more than 500 validators, so follow `nextCursor`.
- Vouchers: `streams` has `agent`, `fee` and `block`, each with `supply` and `holders`. `period` is the current reward period. `miners` maps an address to `[fee, block]` vouchers; it covers part of the accounts, not all holders.
- The same data as pages: [validators](https://flop.trackingport.com/validators) and [miners](https://flop.trackingport.com/miners).

## List your miner

Your miner must be running and ready to serve. Never enter a seed phrase or private key.

1. Open [flop.trackingport.com/miners/submit](https://flop.trackingport.com/miners/submit) and enter the miner account (SS58) and its public HTTPS address. Or post both in [flop-labs/network#1884](https://github.com/flop-labs/network/issues/1884).
2. The site asks that address to sign a fresh random challenge with its session key (`POST /session/info-proof`), and checks that the miner account used that key on chain. The miner is listed once it answers correctly.
3. Endpoints are checked again about every 2 hours, and about every 15 minutes while one isn't ready or has just stopped answering. `endpointOwnership` shows the result.

**Ready** is stricter than listed or verified. A miner is Ready only while all of these pass:

- active registration on chain;
- an endpoint verified from an advertisement signed by the miner account. On the submit page, also sign the message with that account; the signature counts for 7 days;
- a signed offer that is usable now, for the same enclave, model and precision;
- free capacity for the next session.

Every input must be under 5 minutes old, so a miner can leave the list and come back, and the list can be empty. An empty list doesn't mean no miner can accept a session: `view=usable` lists miners with a proven session key, a usable signed offer and free capacity that don't pass every Ready check, mostly because they haven't signed their address. Without that signature, someone else could run the address, pass your chat on to the miner and read it. To see the first check that didn't pass, read `endpoints[].readiness.signedOfferReason` in `/api/v1/miners/{address}`, e.g. `endpoint-unverified`, `no-signed-offer` or `capacity-full`.

## Chat

[flop.trackingport.com/chat](https://flop.trackingport.com/chat) is a chat with FLOP Testnet miners. Its code isn't in this repository.

- You pay from your own wallet, straight to the miner. One payment opens a session, and when the miner signed for several questions, your next ones go into it without a new payment or signature. The session closes after 10 minutes without a question. It works with Talisman, SubWallet or the polkadot.js extension.
- Auto picks the miner: cheapest or fastest, with or without preferring a stronger model, above a success rate you set. You can also choose a miner yourself. Just before paying, the page asks the miner if it is ready; if it is not, or does not answer, nothing is paid. It also leaves out a signed offer that somebody else is already paying for. You also set the most Auto may pay. When the miner has signed its price beforehand, the session opens with that offer at once; otherwise the miner has to accept it first. While blocks are full, the page offers to add 0.05 FLOP priority.
- "Sign once" sets a budget, so you don't confirm every question.
- "Priority" in Settings adds an amount you choose (0.01 to 1 FLOP) to each question's payment, so that it usually waits less when the network is busy. It is off unless you turn it on.
- The chat remembers lasting things you say about yourself, in your own words, and sends them with later questions on the same subject. You see each one under your question and can undo it, or turn memory off.
- If a miner never answers, the escrow is refunded after the channel expires. The [refunds page](https://flop.trackingport.com/refunds) checks any wallet.
- The site relays the requests, so it can see your question and the answer. After you connect a wallet and sign, your chats, your settings, and what the chat remembers about you are saved on the site. They are encrypted with a key the site holds, so its operator can technically read them. You can turn saving off in Settings.

## Things to know

- Amounts are integer strings in planck, 18 decimals: `"480000000000000000"` is 0.48 FLOP. Parse them as big integers. Voucher totals are the exception: decimal strings of vouchers in `/api/v1/network/stats`, plain numbers in `/api/vouchers`.
- Times are UTC, ISO 8601. Each answer says when its inputs were read (`generatedAt`, `liveAt`, `proofAt`, `balanceAt`, `versionsAt`). `stale: true` means a source is behind. `history.status: "updating"` means the miner list is current but our session counter is catching up: until then activity and the totals that need it are `null`, not zero. `offers.status: "unavailable"` means FLOP's list of signed offers can't be read, so totals that need it are `null` too.
- Validator data is read by TrackingPort's own node about every 5 minutes, over the last 600 blocks. `share` is blocks produced divided by blocks expected: `1` is as expected, `1.12` is 112%.
- `hardware`, `calibration`, `stake`, `strikes` and `networkTests` of `/api/v1/miners/{address}` are read from the chain about once a day; `chainReadAt` says when. The GPU names are what the miner declared itself, not confirmed by the network: `status` is `declared`, `not-declared` or `unknown`.
- Miner pages come from a snapshot rebuilt about every 5 minutes. If `generatedAt` changes while you page, start again from the first page.
- Answers are cached for 60 seconds, except `/api/v1/pick`, which isn't cached; please don't poll it faster than that. `/api/v1/miners`, `/api/v1/miners/{address}`, its `/offers` and `/health`, `/api/v1/models`, `/api/v1/network/stats`, `/api/v1/network/history`, `/api/v1/validators` and `/api/v1/validators/{address}` send an `ETag`: send it back as `If-None-Match` and an unchanged answer is a `304`.
- Unknown parameters are refused with `400`, so don't add cache-busting parameters.
- Cross-origin `GET` and `HEAD` are allowed, so a web page can call the API directly.
- Python's built-in `urllib` must send its own `User-Agent`: the default `Python-urllib/3.x` is refused by the site's firewall. `requests` and `httpx` work as they are.
- A miner's `terms.signedOffer` is the last offer seen, not a quote. Fetch and verify the signed offer from the miner before funding a channel. Each offer serves once: when two payments use the same one, the later one fails and still pays its chain fee. `offer=current` keeps only miners with an offer that is usable now. With `model`, it keeps those with an offer for that model: read its price from `terms.offers`, because `terms.current` is the cheapest offer over all models of the miner. In `view=usable` an offer counts until one minute before its expected end; elsewhere the margin is larger.
- Missing observations are `null` or `"unknown"`, never a made-up zero.

## Examples

Each runs as is, with no API key.

| File | What it does |
| --- | --- |
| [`examples/js/validators.mjs`](examples/js/validators.mjs) | Top block producers, and one validator's row (Node 18+) |
| [`examples/js/miners.mjs`](examples/js/miners.mjs) | Every verified live miner for a model, across all pages |
| [`examples/js/pick.mjs`](examples/js/pick.mjs) | One miner to use now and up to two spares, with price and success rate |
| [`examples/js/watch-validator.mjs`](examples/js/watch-validator.mjs) | Prints a line when a validator's state, blocks or version change, using `ETag` |
| [`examples/python/validators.py`](examples/python/validators.py) | Validators by state and version, standard library only |
| [`examples/python/miners.py`](examples/python/miners.py) | Verified miners with a signed offer, cheapest first (`pip install requests`) |

```sh
node examples/js/validators.mjs 5CoLzufJLSabdjsPJn7pCSuWRr3gj3kFGQrNYjYskv6SUpYF
python examples/python/validators.py
```

The OpenAPI file also works with Postman, Swagger UI and client generators such as `openapi-generator`.

## Changes

The API is versioned in the path (`/api/v1/...`). Fields may be added without notice; a field won't be removed or change meaning within `v1`. `/api/vouchers`, `/api/v1/pick`, `/api/v1/models`, `/api/v1/network/stats`, `/api/v1/network/history` and `/api/v1/miners/{address}/health` are beta and can still change.

## License

Everything in this repository is MIT licensed. See [LICENSE](LICENSE).
