import { baseSepolia, foundry } from "viem/chains";
import { formatEther, isAddress, type Address, type Chain } from "viem";
import type { ArenaGame } from "./scores";

/** On-chain game ids used by SeedrushVault. Never renumber. */
export const GAME_ID: Record<ArenaGame, number> = {
  blockfall: 1,
  paddle: 2,
  sudoku: 3,
  snake: 4,
};

export const ARENA_GAMES: readonly ArenaGame[] = ["blockfall", "paddle", "sudoku", "snake"];

export function gameFromId(id: number): ArenaGame | null {
  return ARENA_GAMES.find((game) => GAME_ID[game] === id) ?? null;
}

/** Shares of the payout after the platform fee, in basis points. Missing places go to 1st. */
export const PAYOUT_SPLIT = [6_000, 2_500, 1_500] as const;
export const MIN_ENTRIES = 2;

export const SUPPORTED_CHAINS: Record<number, Chain> = {
  [baseSepolia.id]: baseSepolia,
  [foundry.id]: foundry,
};

export interface PublicChainConfig {
  readonly chain: Chain;
  readonly rpcUrl: string;
  readonly vault: Address;
}

/** Reads the public chain settings. Null means paid play is not configured on this deployment. */
export function publicChainConfig(): PublicChainConfig | null {
  const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID);
  const chain = SUPPORTED_CHAINS[chainId];
  const vault = process.env.NEXT_PUBLIC_VAULT_ADDRESS;
  if (!chain || !vault || !isAddress(vault) || /^0x0{40}$/i.test(vault)) return null;
  const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL || chain.rpcUrls.default.http[0]!;
  return { chain, rpcUrl, vault };
}

/** Days since the Unix epoch in UTC, matching `SeedrushVault.today()`. */
export function dayNumber(date = new Date()): number {
  return Math.floor(date.getTime() / 86_400_000);
}

export function dayLabel(day: number): string {
  return new Date(day * 86_400_000).toISOString().slice(0, 10);
}

/** Wei to a short ETH string, for example "0.0025". */
export function formatEth(wei: bigint | string): string {
  const text = formatEther(typeof wei === "string" ? BigInt(wei) : wei);
  const [whole, frac = ""] = text.split(".");
  const trimmed = frac.slice(0, 6).replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole!;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Splits a pool the same way the contract does. */
export function splitPool(pool: bigint, feeBps: number, winners: number): { fee: bigint; prizes: [bigint, bigint, bigint] } {
  const fee = (pool * BigInt(feeBps)) / 10_000n;
  const payout = pool - fee;
  const second = winners >= 2 ? (payout * BigInt(PAYOUT_SPLIT[1])) / 10_000n : 0n;
  const third = winners >= 3 ? (payout * BigInt(PAYOUT_SPLIT[2])) / 10_000n : 0n;
  return { fee, prizes: [payout - second - third, second, third] };
}

export const VAULT_STATUS = ["open", "results", "cancelled"] as const;
export type VaultStatus = (typeof VAULT_STATUS)[number];

/** A vault as the API returns it. Amounts are wei strings. */
export interface VaultView {
  readonly game: ArenaGame;
  readonly day: number;
  readonly date: string;
  readonly status: VaultStatus;
  readonly entryFee: string;
  readonly pool: string;
  readonly entries: number;
  readonly feeBps: number;
  readonly claimsOpenAt: number;
  readonly winners: readonly { readonly place: number; readonly wallet: string; readonly prize: string; readonly claimed: boolean }[];
  readonly you: { readonly entered: boolean; readonly refunded: boolean; readonly played: boolean; readonly score: number | null } | null;
}

export interface PaidRunEntry {
  readonly wallet: string;
  readonly score: number;
  readonly stat: number;
  readonly finishedAt: string;
  readonly hash: string;
}
