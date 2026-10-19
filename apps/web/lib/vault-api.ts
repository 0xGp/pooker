import type { Address, PublicClient, WalletClient } from "viem";
import type { ArenaGame } from "./scores";
import { seedrushVaultAbi } from "./vault-abi";
import { GAME_ID, type PaidRunEntry, type VaultView } from "./vault";

export type ApiResult<T> = { ok: true; value: T } | { ok: false; error: string };

async function call<T>(path: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, { cache: "no-store", ...init });
    const body = (await res.json()) as T & { error?: string };
    if (!res.ok) return { ok: false, error: body.error ?? `Request failed (${res.status}).` };
    return { ok: true, value: body };
  } catch {
    return { ok: false, error: "Could not reach the server." };
  }
}

function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return call<T>(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

export type VaultsResponse =
  | { readonly configured: false }
  | {
      readonly configured: true;
      readonly today: number;
      readonly chainTime: number;
      readonly chainId: number;
      readonly vault: Address;
      readonly feeBps: number;
      readonly entryFees: Record<ArenaGame, string>;
      readonly vaults: VaultView[];
    };

export function fetchVaults(): Promise<ApiResult<VaultsResponse>> {
  return call<VaultsResponse>("/api/vaults");
}

export function fetchVaultRuns(game: ArenaGame, day: number): Promise<ApiResult<{ runs: PaidRunEntry[]; seed: string | null }>> {
  return call(`/api/vaults/${game}/${day}`);
}

export interface PaidTicket {
  readonly ticket: string;
  readonly game: ArenaGame;
  readonly day: number;
  readonly seed: string;
  readonly issuedAt: number;
  readonly expiresAt: number;
}

export function requestTicket(game: ArenaGame): Promise<ApiResult<PaidTicket>> {
  return post("/api/paid/tickets", { game });
}

export interface PaidVerdict {
  readonly status: "verified" | "rejected";
  readonly reason: string | null;
  readonly score: number;
  readonly hash: string;
  readonly rank: number | null;
  readonly day: number;
}

export function submitPaidRun(ticket: string, log: unknown, claim: { score: number; hash: string }): Promise<ApiResult<PaidVerdict>> {
  return post("/api/paid/runs", { ticket, log, claim });
}

function errorText(error: unknown): string {
  if (error && typeof error === "object" && "shortMessage" in error && typeof error.shortMessage === "string") return error.shortMessage;
  return error instanceof Error ? error.message.split("\n")[0]! : "Transaction failed.";
}

async function send(
  publicClient: PublicClient,
  wallet: WalletClient,
  write: (account: Address) => Promise<`0x${string}`>,
): Promise<ApiResult<`0x${string}`>> {
  try {
    const account = wallet.account?.address ?? (await wallet.getAddresses())[0];
    if (!account) return { ok: false, error: "No wallet account." };
    const hash = await write(account);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") return { ok: false, error: "The transaction reverted." };
    return { ok: true, value: hash };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}

export function enterVault(publicClient: PublicClient, wallet: WalletClient, vault: Address, game: ArenaGame, fee: bigint) {
  return send(publicClient, wallet, (account) =>
    wallet.writeContract({ account, chain: wallet.chain, address: vault, abi: seedrushVaultAbi, functionName: "enter", args: [GAME_ID[game]], value: fee }),
  );
}

export function claimPrize(publicClient: PublicClient, wallet: WalletClient, vault: Address, game: ArenaGame, day: number) {
  return send(publicClient, wallet, (account) =>
    wallet.writeContract({ account, chain: wallet.chain, address: vault, abi: seedrushVaultAbi, functionName: "claim", args: [GAME_ID[game], day] }),
  );
}

export function refundEntry(publicClient: PublicClient, wallet: WalletClient, vault: Address, game: ArenaGame, day: number) {
  return send(publicClient, wallet, (account) =>
    wallet.writeContract({ account, chain: wallet.chain, address: vault, abi: seedrushVaultAbi, functionName: "refund", args: [GAME_ID[game], day] }),
  );
}
