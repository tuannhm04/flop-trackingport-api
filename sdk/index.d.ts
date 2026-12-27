export declare const VERSION: string;
export type Mode = "cheap" | "cheap-strong" | "fast" | "fast-strong";
export interface Offer { minEscrow: string; model?: string | null; maxTurns?: number; maxDurationBlocks?: string; expiryBlock?: string; validUntil?: string | null; [field: string]: unknown }
export interface Miner { address: string; endpoint: string | null; ready: boolean; advertisedModel?: string | null; activity?: { settled24h?: number; opened24h?: number; [field: string]: unknown } | null; readiness?: { offer?: Offer | null; [field: string]: unknown } | null; terms?: { current?: Offer | null; offers?: { model?: string | null; eligible?: Offer | null; [field: string]: unknown }[]; [field: string]: unknown } | null; [field: string]: unknown }
export interface MinerPage { generatedAt: string; total: number; nextCursor: string | null; stale?: boolean; data: Miner[]; [field: string]: unknown }
export interface MinerRows { generatedAt: string; stale: boolean; /** Pages came from two readings of the network. */ mixed: boolean; /** false when maxPages cut the list. */ complete: boolean; data: Miner[] }
export interface PickedMiner { address: string; endpoint: string; model: string | null; minEscrow: string | null; minEscrowFlop: string | null; minEscrowSource?: "signed-offer" | "operator-list" | "paid-on-chain-6h" | "unknown" | null; /** Only when minEscrow is null: an estimate the miner may refuse. */ likelyEscrowFlop?: string; likelyEscrowSource?: "paid-mixed" | "same-operator" | "older-offer"; successRate24h: number; opened24h: number; settled24h: number; /** Sessions opened without a signed offer in 6 h; missing when none was seen. */ direct6h?: { opened: number; accepted: number; ended: number; settled: number; /** Sessions whose time to accept was seen, how many of them were accepted within 60 s, and the middle time in seconds. Missing when none was timed. */ timed?: number; within60s?: number; medianSec?: number } | null; /** Accepted sessions, opened in the last hour, not finished; null when not counted. */ unfinished1h?: number | null; /** Compute held by open sessions: used is a share (0.85 means 85%). Null when unknown. */ load?: { used: number; sessions: number } | null; [field: string]: unknown }
export interface Pick { generatedAt: string; ageSeconds: number; stale: boolean; miner: PickedMiner | null; reason: string | null; backups: PickedMiner[]; [field: string]: unknown }
export interface PriceFilter { model?: string; /** Highest minimum escrow, in FLOP. */ max?: string | number }
type Query = Record<string, string | number | boolean | null | undefined>;
type Json = Record<string, any>;
export interface Client {
  miners(filters?: Query): Promise<MinerPage>;
  allMiners(filters?: Query, options?: { maxPages?: number }): Promise<MinerRows>;
  ready(filter?: PriceFilter): Promise<MinerRows>;
  usable(filter?: PriceFilter): Promise<MinerRows>;
  cheapest(filter?: PriceFilter): Promise<MinerRows>;
  pick(options?: PriceFilter & { mode?: Mode; rate?: number; settled?: number; /** How you will open the session: with an offer the miner signed, or waiting for it to accept (default). */ opening?: "accept" | "offer"; /** Most spare miners to name, 0 to 12. Default 2. */ spares?: number; /** Choose only from these miner addresses, up to 100, with commas between them. */ among?: string }): Promise<Pick>;
  miner(address: string): Promise<Json>;
  offers(address: string): Promise<Json>;
  health(address: string): Promise<Json>;
  models(): Promise<Json>;
  operators(filters?: Query): Promise<Json>;
  validators(filters?: Query): Promise<Json>;
  validator(address: string): Promise<Json>;
  stats(): Promise<Json>;
  history(options?: { days?: number; model?: string }): Promise<Json>;
  vouchers(): Promise<Json>;
}
export declare class ApiError extends Error { status: number; url: string; retryAfter: number | null }
export declare function formatFlop(planck: string | number | bigint | null | undefined): string | null;
export declare function currentOffer(miner: Miner | null | undefined, model?: string): Offer | null;
export declare function createClient(options?: { baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }): Client;
