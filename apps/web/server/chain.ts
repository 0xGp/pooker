import { createPublicClient, createWalletClient, http, isHex, type Address, type PublicClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { seedrushVaultAbi } from "../lib/vault-abi";
import { GAME_ID, VAULT_STATUS, publicChainConfig, type PublicChainConfig, type VaultStatus } from "../lib/vault";
import type { ArenaGame } from "../lib/scores";

export interface ServerChain extends PublicChainConfig {
  readonly client: PublicClient;
}

const globalForChain = globalThis as unknown as { seedrushChain?: ServerChain | null };

/** Null when paid play is not configured. */
export function serverChain(): ServerChain | null {
  if (globalForChain.seedrushChain !== undefined) return globalForChain.seedrushChain;
  const config = publicChainConfig();
  const chain = config
    ? { ...config, client: createPublicClient({ chain: config.chain, transport: http(process.env.RPC_URL || config.rpcUrl) }) as PublicClient }
    : null;
  globalForChain.seedrushChain = chain;
  return chain;
}

export interface ChainVault {
  readonly status: VaultStatus;
  readonly pool: bigint;
  readonly entryFee: bigint;
  readonly entries: number;
  readonly feeBps: number;
  readonly claimedMask: number;
  readonly claimsOpenAt: number;
  readonly winners: readonly Address[];
  readonly prizes: readonly bigint[];
}

export async function chainToday(chain: ServerChain): Promise<number> {
  return chain.client.readContract({ address: chain.vault, abi: seedrushVaultAbi, functionName: "today" });
}

/** Latest block timestamp in seconds. Local Anvil can run ahead of the wall clock. */
export async function chainNow(chain: ServerChain): Promise<number> {
  const block = await chain.client.getBlock({ blockTag: "latest" });
  return Number(block.timestamp);
}

export async function readVault(chain: ServerChain, game: ArenaGame, day: number): Promise<ChainVault> {
  const v = await chain.client.readContract({
    address: chain.vault,
    abi: seedrushVaultAbi,
    functionName: "getVault",
    args: [GAME_ID[game], day],
  });
  return {
    status: VAULT_STATUS[v.status] ?? "open",
    pool: v.pool,
    entryFee: v.entryFee,
    entries: v.entries,
    feeBps: v.feeBps,
    claimedMask: v.claimedMask,
    claimsOpenAt: Number(v.claimsOpenAt),
    winners: v.winners,
    prizes: v.prizes,
  };
}

export async function readEntryFee(chain: ServerChain, game: ArenaGame): Promise<bigint> {
  return chain.client.readContract({ address: chain.vault, abi: seedrushVaultAbi, functionName: "entryFee", args: [GAME_ID[game]] });
}

export async function readFeeBps(chain: ServerChain): Promise<number> {
  return chain.client.readContract({ address: chain.vault, abi: seedrushVaultAbi, functionName: "feeBps" });
}

export async function readEntry(chain: ServerChain, game: ArenaGame, day: number, wallet: Address): Promise<{ entered: boolean; refunded: boolean }> {
  const [entered, refunded] = await Promise.all([
    chain.client.readContract({ address: chain.vault, abi: seedrushVaultAbi, functionName: "hasEntered", args: [GAME_ID[game], day, wallet] }),
    chain.client.readContract({ address: chain.vault, abi: seedrushVaultAbi, functionName: "refunded", args: [GAME_ID[game], day, wallet] }),
  ]);
  return { entered, refunded };
}

/** The operator wallet that posts results. Only the finalizer uses it. */
export function operatorWallet(chain: ServerChain) {
  const key = process.env.OPERATOR_PRIVATE_KEY;
  if (!key || !isHex(key) || key.length !== 66) return null;
  return createWalletClient({ account: privateKeyToAccount(key), chain: chain.chain, transport: http(process.env.RPC_URL || chain.rpcUrl) });
}
