// Read-only client for the TrackingPort API (FLOP Testnet, unofficial). No key, no wallet, no dependencies.
// Node 18+ and browsers. It never signs, pays or contacts a miner.
export const VERSION = "0.1.8";
const DEFAULT_BASE = "https://flop.trackingport.com";
const KEEP_MS = 60_000; // the API keeps its answers 60 s, so asking sooner brings nothing new
const KEEP_ANSWERS = 40;
const inNode = typeof process !== "undefined" && !!process.versions?.node;

export class ApiError extends Error {
  constructor(message, { status = 0, url = "", retryAfter = null, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "ApiError";
    this.status = status; // 0: no answer at all
    this.url = url;
    this.retryAfter = retryAfter; // seconds, when the server says so
  }
}

/** Planck (integer string, 18 decimals) to an exact FLOP string: "480000000000000000" -> "0.48". null stays null. */
export function formatFlop(planck) {
  if (planck === null || planck === undefined || !/^\d+$/.test(String(planck))) return null;
  const text = String(BigInt(planck)).padStart(19, "0");
  const rest = text.slice(-18).replace(/0+$/, "");
  return text.slice(0, -18) + (rest ? "." + rest : "");
}

const lower = (a, b) => (BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0);

/**
 * The signed offer a row can be opened with now, or null: the cheapest one, or the cheapest one for `model`.
 * Name the model when you want one: a miner can serve several, and terms.current is the cheapest of them all.
 */
export function currentOffer(miner, model) {
  const wanted = model ? String(model).toLowerCase() : null, fits = (offer) => !!offer && (!wanted || String(offer.model ?? "").toLowerCase() === wanted);
  if (miner?.ready === true && miner.readiness?.offer) return fits(miner.readiness.offer) ? miner.readiness.offer : null;
  if (!wanted) return miner?.terms?.current || null;
  const now = Date.now();
  return (miner?.terms?.offers ?? []).filter((o) => fits(o) && o.eligible?.minEscrow && Date.parse(o.eligible.validUntil) >= now)
    .map(({ eligible, ...offer }) => ({ ...offer, ...eligible })).sort((a, b) => lower(a.minEscrow, b.minEscrow))[0] ?? null;
}

const byPrice = (model) => (a, b) => {
  const x = currentOffer(a, model)?.minEscrow, y = currentOffer(b, model)?.minEscrow;
  if (!x || !y) return x ? -1 : y ? 1 : 0; // an unknown price goes last, it is not free
  return lower(x, y) || (b.activity?.settled24h ?? 0) - (a.activity?.settled24h ?? 0);
};

export function createClient({ baseUrl = DEFAULT_BASE, fetch: ask = globalThis.fetch, timeoutMs = 20_000 } = {}) {
  if (typeof ask !== "function") throw new TypeError("this runtime has no fetch: use Node 18 or newer");
  const base = new URL(baseUrl).origin;
  const kept = new Map(); // url -> { at, etag, text }

  async function get(path, params = {}, { keep = true, reuse = true } = {}) {
    const url = new URL(path, base);
    for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
    const href = url.href, held = keep ? kept.get(href) : undefined;
    if (held && reuse && Date.now() - held.at < KEEP_MS) return JSON.parse(held.text);
    const headers = { accept: "application/json" };
    if (inNode) headers["user-agent"] = "flop-trackingport/" + VERSION;
    if (held?.etag) headers["if-none-match"] = held.etag;
    let res, text;
    try {
      res = await ask(href, { headers, signal: AbortSignal.timeout(timeoutMs) });
      text = await res.text();
    } catch (cause) {
      throw new ApiError(cause?.name === "TimeoutError" ? `no answer within ${timeoutMs / 1000} s` : "could not reach " + base, { url: href, cause });
    }
    if (res.status === 304 && held) {
      held.at = Date.now();
      return JSON.parse(held.text);
    }
    let body;
    try { body = JSON.parse(text); } catch { body = null; }
    if (!res.ok || body === null || typeof body !== "object") {
      const wait = Number(res.headers.get("retry-after"));
      const why = typeof body?.error === "string" ? body.error : res.status === 429 ? "too many requests, or the site reached its daily limit" : res.ok ? "the answer is not JSON" : "the server did not answer normally";
      throw new ApiError(`${res.status}: ${why}`, { status: res.status, url: href, retryAfter: wait > 0 ? wait : null });
    }
    if (keep) {
      kept.delete(href);
      kept.set(href, { at: Date.now(), etag: res.headers.get("etag"), text });
      if (kept.size > KEEP_ANSWERS) kept.delete(kept.keys().next().value);
    }
    return body;
  }
  const one = (address, tail = "") => {
    if (!/^[1-9A-HJ-NP-Za-km-z]{47,50}$/.test(String(address))) throw new TypeError("not an SS58 address: " + String(address).slice(0, 60));
    return address + tail;
  };

  const client = {
    /** One page. Filters: view, limit, cursor, model, operator, verification, offer, capacity, maxMinEscrow. */
    miners: (filters = {}) => get("/api/v1/miners", filters),
    /**
     * Every page of a miner list. The list can be rebuilt between two pages: it then starts again once, and if that happens
     * again the rows are joined, one per account and endpoint, and `mixed` is true.
     */
    async allMiners(filters = {}, { maxPages = 30 } = {}) {
      const { limit, cursor: from, ...rest } = filters;
      for (let attempt = 0; ; attempt++) {
        const rows = new Map();
        let cursor = null, first = null, mixed = false, pages = 0;
        do {
          const page = await get("/api/v1/miners", { ...rest, limit: 100, cursor }, { reuse: false });
          first ??= page;
          if (page.generatedAt !== first.generatedAt) mixed = true;
          if (mixed && attempt === 0) break;
          for (const row of page.data) rows.set(row.address + " " + row.endpoint, row);
          cursor = page.nextCursor;
        } while (cursor && ++pages < maxPages);
        if (mixed && attempt === 0) continue;
        return { generatedAt: first.generatedAt, stale: first.stale === true, mixed, complete: !cursor, data: [...rows.values()] };
      }
    },
    /** Miners that pass every readiness check now. Often empty: few miners sign their endpoint. */
    ready: ({ model, max } = {}) => client.allMiners({ view: "ready", model, offer: model ? "current" : undefined, maxMinEscrow: max }),
    /** Miners with a proven session key, a current signed offer and free room that do not pass every Ready check. */
    usable: ({ model, max } = {}) => client.allMiners({ view: "usable", model, offer: model ? "current" : undefined, maxMinEscrow: max }),
    /** Ready and usable miners together, lowest minimum escrow first. With a model: by the price of that model. */
    async cheapest({ model, max } = {}) {
      const [ready, usable] = await Promise.all([client.ready({ model, max }), client.usable({ model, max })]);
      const seen = new Set(ready.data.map((x) => x.address));
      return { generatedAt: usable.generatedAt, stale: ready.stale || usable.stale, mixed: ready.mixed || usable.mixed || ready.generatedAt !== usable.generatedAt, complete: ready.complete && usable.complete, data: [...ready.data, ...usable.data.filter((x) => !seen.has(x.address))].sort(byPrice(model)) };
    },
    /** One miner to use now and spares, two unless `spares` says more, by the rules of Auto in the TrackingPort chat. Never kept: ask before each session. */
    pick: ({ mode, model, max, rate, settled, opening, spares, among } = {}) => get("/api/v1/pick", { mode, model, max, rate, settled, opening, spares, among }, { keep: false }),
    miner: async (address) => get("/api/v1/miners/" + one(address)),
    offers: async (address) => get("/api/v1/miners/" + one(address, "/offers")),
    health: async (address) => get("/api/v1/miners/" + one(address, "/health")),
    models: () => get("/api/v1/models"),
    operators: (filters = {}) => get("/api/v1/operators", filters),
    /** One page. Filters: state, version, inSet, activeSet, jailed, sort, limit, cursor. */
    validators: (filters = {}) => get("/api/v1/validators", filters),
    validator: async (address) => get("/api/v1/validators/" + one(address)),
    stats: () => get("/api/v1/network/stats"),
    /** Miners, sessions and prices paid, one row per finished UTC day, oldest first. */
    history: ({ days, model } = {}) => get("/api/v1/network/history", { days, model }),
    vouchers: () => get("/api/vouchers")
  };
  return client;
}
