/**
 * Pooker ↔ Zama FHEVM client (@zama-fhe/sdk).
 * Docs: https://docs.zama.org/protocol/sdk/getting-started/quick-start
 */

import { ZamaSDK } from "@zama-fhe/sdk";
import { sepolia as sepoliaFhe, type FheChain } from "@zama-fhe/sdk/chains";
import { createConfig } from "@zama-fhe/sdk/viem";
import { web } from "@zama-fhe/sdk/web";
import {
  createPublicClient,
  createWalletClient,
  custom,
  decodeEventLog,
  getAddress,
  http,
  type Account,
  type Address,
  type Hex,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { NO_CAPTURE, POOKER_ABI } from "./pooker-abi";

export const POOKER_ADDRESS = (process.env.NEXT_PUBLIC_POOKER_ADDRESS || "") as Address | "";
export { NO_CAPTURE };

/** Chunk sealCells so each tx stays under FHEVM gas limits. */
const SEAL_CHUNK = 8;
const MANAGED_KEY = "pooker.managedKey.v1";

/** Injected (MetaMask) or system-managed private key in this browser. */
let managedPrivateKey: Hex | null = null;
let managedAccount: Account | null = null;

function readStoredManagedKey(): Hex | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MANAGED_KEY);
    if (!raw || !/^0x[a-fA-F0-9]{64}$/.test(raw)) return null;
    return raw as Hex;
  } catch {
    return null;
  }
}

export function clearManagedPookerWallet(): void {
  managedPrivateKey = null;
  managedAccount = null;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(MANAGED_KEY);
    } catch {
      // ignore
    }
  }
  disposePookerSdk();
}

export function setManagedPookerWallet(privateKey: Hex): Address {
  const account = privateKeyToAccount(privateKey);
  managedPrivateKey = privateKey;
  managedAccount = account;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(MANAGED_KEY, privateKey);
  }
  disposePookerSdk();
  return account.address;
}

/** Restore system wallet from this browser if one was created earlier. */
export function restoreManagedPookerWallet(): Address | null {
  const pk = readStoredManagedKey();
  if (!pk) return null;
  return setManagedPookerWallet(pk);
}

export function hasManagedPookerWallet(): boolean {
  return Boolean(managedPrivateKey || readStoredManagedKey());
}

/**
 * Ask the server to top up this address from POOKER_DEPLOYER_PRIVATE_KEY
 * when balance is low. Sponsor key never reaches the browser.
 */
export async function ensurePookerGasSponsored(address: Address): Promise<{ funded: boolean; balance?: string }> {
  const res = await fetch("/api/pooker/gas", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address }),
  });
  const data = (await res.json()) as { error?: string; funded?: boolean; balance?: string };
  if (!res.ok) throw new Error(data.error || `Gas sponsor failed (${res.status})`);
  return { funded: Boolean(data.funded), ...(data.balance ? { balance: data.balance } : {}) };
}

export function pookerConfigured(): boolean {
  return typeof POOKER_ADDRESS === "string" && /^0x[a-fA-F0-9]{40}$/.test(POOKER_ADDRESS);
}

function sepoliaRpc(): string {
  return process.env.NEXT_PUBLIC_SEPOLIA_RPC || process.env.NEXT_PUBLIC_RPC_URL || sepoliaFhe.network;
}

function pookerChain(): FheChain {
  return {
    ...sepoliaFhe,
    network: sepoliaRpc(),
    relayerUrl: process.env.NEXT_PUBLIC_ZAMA_RELAYER_URL || sepoliaFhe.relayerUrl,
  } as const satisfies FheChain;
}

export function getPookerPublicClient(): PublicClient {
  return createPublicClient({
    chain: sepolia,
    transport: http(sepoliaRpc()),
  });
}

export async function getBrowserWalletClient(): Promise<WalletClient> {
  const eth =
    typeof window !== "undefined"
      ? (window as Window & { ethereum?: Parameters<typeof custom>[0] }).ethereum
      : undefined;
  if (!eth) throw new Error("No browser wallet. Install MetaMask (Sepolia).");
  return createWalletClient({
    chain: sepolia,
    transport: custom(eth),
  });
}

/** Prefer system-managed key when set; otherwise MetaMask. */
export async function getPookerWalletClient(): Promise<WalletClient> {
  if (!managedPrivateKey) {
    const stored = readStoredManagedKey();
    if (stored) setManagedPookerWallet(stored);
  }
  if (managedPrivateKey && managedAccount) {
    return createWalletClient({
      account: managedAccount,
      chain: sepolia,
      transport: http(sepoliaRpc()),
    });
  }
  return getBrowserWalletClient();
}

export async function connectPookerWallet(): Promise<Address> {
  clearManagedPookerWallet();
  const eth =
    typeof window !== "undefined"
      ? (window as Window & { ethereum?: Parameters<typeof custom>[0] }).ethereum
      : undefined;
  if (!eth) throw new Error("No browser wallet. Install MetaMask (Sepolia).");
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts[0]) throw new Error("Wallet returned no account.");
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: `0x${sepolia.id.toString(16)}` }],
    });
  } catch {
    // User may already be on Sepolia or reject — continue; writes will fail clearly.
  }
  disposePookerSdk();
  return getAddress(accounts[0]);
}

/**
 * One system wallet per browser/device (localStorage).
 * Reuses the stored key unless `forceNew` — never mint a new wallet on every open.
 */
export async function useSystemPookerWallet(
  privateKey?: Hex,
  opts?: { forceNew?: boolean },
): Promise<Address> {
  if (!opts?.forceNew) {
    const existing = restoreManagedPookerWallet();
    if (existing) return existing;
  }
  const { generatePrivateKey } = await import("viem/accounts");
  const pk = privateKey ?? generatePrivateKey();
  return setManagedPookerWallet(pk);
}

export function getManagedPookerAddress(): Address | null {
  if (managedAccount) return managedAccount.address;
  const restored = restoreManagedPookerWallet();
  return restored;
}

/** Live Sepolia ETH balance for the system wallet (for fund UI). */
export async function readPookerWalletBalance(address: Address): Promise<string> {
  const bal = await getPookerPublicClient().getBalance({ address });
  const { formatEther } = await import("viem");
  return formatEther(bal);
}

export const SEPOLIA_FAUCET_GOOGLE =
  "https://cloud.google.com/application/web3/faucet/ethereum/sepolia";

let sdkSingleton: ZamaSDK | null = null;

export async function getPookerSdk(): Promise<ZamaSDK> {
  if (typeof window === "undefined") throw new Error("Pooker SDK is browser-only.");
  if (sdkSingleton) return sdkSingleton;
  const chain = pookerChain();
  const config = createConfig({
    chains: [chain],
    publicClient: getPookerPublicClient(),
    walletClient: await getPookerWalletClient(),
    relayers: { [chain.id]: web() },
  });
  sdkSingleton = new ZamaSDK(config);
  return sdkSingleton;
}

export function disposePookerSdk(): void {
  sdkSingleton?.dispose();
  sdkSingleton = null;
}

/** Serialize all managed-wallet writes — parallel voidEncryptedMove was racing nonces. */
let chainWriteTail: Promise<unknown> = Promise.resolve();

function enqueueChainWrite<T>(fn: () => Promise<T>): Promise<T> {
  const run = chainWriteTail.then(fn, fn);
  chainWriteTail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function txErrorText(err: unknown): string {
  if (err instanceof Error) return `${err.message}\n${err.stack ?? ""}`;
  return String(err);
}

function isRetryableSendError(err: unknown): boolean {
  const text = txErrorText(err);
  return /replacement transaction underpriced|transaction underpriced|nonce too low|already known|fee cap less than block base fee|max fee per gas less than block base fee|timeout|timed out|429|502|503|ECONNRESET|ETIMEDOUT/i.test(
    text,
  );
}

/** Public RPCs often return ~2 wei tip — force a Sepolia-safe floor and bump on retries. */
async function pookerFeeOverrides(attempt: number): Promise<{
  maxFeePerGas: bigint;
  maxPriorityFeePerGas: bigint;
}> {
  const client = getPookerPublicClient();
  const block = await client.getBlock();
  const base = block.baseFeePerGas ?? 1_000_000_000n;
  const floorTip = 2_000_000_000n; // 2 gwei
  let tip = floorTip;
  try {
    const est = await client.estimateFeesPerGas();
    if (est.maxPriorityFeePerGas && est.maxPriorityFeePerGas > tip) tip = est.maxPriorityFeePerGas;
  } catch {
    // keep floor
  }
  const mult = 100n + BigInt(attempt) * 30n; // 1.0×, 1.3×, 1.6×…
  tip = (tip * mult) / 100n;
  const maxFee = (((base * 2n) + tip) * mult) / 100n;
  return { maxFeePerGas: maxFee < tip ? tip : maxFee, maxPriorityFeePerGas: tip };
}

async function waitTx(hash: Hex) {
  const receipt = await getPookerPublicClient().waitForTransactionReceipt({
    hash,
    timeout: 180_000,
  });
  if (receipt.status !== "success") {
    console.warn("[Pooker FHE] chain tx reverted", { hash, status: receipt.status, gasUsed: receipt.gasUsed.toString() });
    throw new Error(`On-chain tx reverted (${hash.slice(0, 10)}…)`);
  }
  console.log("[Pooker FHE] chain tx ok", { hash, gasUsed: receipt.gasUsed.toString() });
  return receipt;
}

function matchIdFromCreateReceipt(receipt: { logs: readonly { data: Hex; topics: readonly Hex[] }[] }): bigint | null {
  for (const log of receipt.logs) {
    try {
      const parsed = decodeEventLog({
        abi: POOKER_ABI,
        data: log.data,
        topics: log.topics as [Hex, ...Hex[]],
      });
      if (parsed.eventName === "MatchCreated") {
        const id = (parsed.args as { matchId?: bigint }).matchId;
        if (typeof id === "bigint") return id;
      }
    } catch {
      // other contracts / noise
    }
  }
  return null;
}

/** Public RPCs under-estimate FHEVM gas; floor avoids "gas required exceeds allowance". */
const FHE_GAS_FLOOR: Record<string, bigint> = {
  sealCells: 12_000_000n,
  applyMove: 3_500_000n,
  peekMoveTrail: 3_000_000n,
  openVisionBatch: 2_500_000n,
  markBoardSealed: 300_000n,
  createSoloMatch: 500_000n,
  createMatch: 500_000n,
  joinMatch: 300_000n,
};

async function writeContractOnce(
  account: Address,
  functionName: string,
  args: readonly unknown[],
  value: bigint | undefined,
  attempt: number,
): Promise<Hex> {
  const wallet = await getPookerWalletClient();
  const fees = await pookerFeeOverrides(attempt);
  const gas = FHE_GAS_FLOOR[functionName] ?? 1_500_000n;
  console.log("[Pooker FHE] chain write", {
    functionName,
    attempt,
    gas: gas.toString(),
    maxFeePerGas: fees.maxFeePerGas.toString(),
    maxPriorityFeePerGas: fees.maxPriorityFeePerGas.toString(),
  });
  const base = {
    chain: sepolia,
    account: managedAccount ?? account,
    address: POOKER_ADDRESS as Address,
    abi: POOKER_ABI,
    args: args as never,
    gas,
    maxFeePerGas: fees.maxFeePerGas,
    maxPriorityFeePerGas: fees.maxPriorityFeePerGas,
  } as const;
  if (value !== undefined) {
    return wallet.writeContract({
      ...base,
      functionName: functionName as "peekMoveTrail",
      value,
    });
  }
  return wallet.writeContract({
    ...base,
    functionName: functionName as "createSoloMatch",
  });
}

async function writeAndWait(
  account: Address,
  functionName: string,
  args: readonly unknown[],
  value?: bigint,
): Promise<Hex> {
  if (!pookerConfigured()) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  return enqueueChainWrite(async () => {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const hash = await writeContractOnce(account, functionName, args, value, attempt);
        await waitTx(hash);
        return hash;
      } catch (err) {
        lastErr = err;
        if (!isRetryableSendError(err) || attempt === 4) throw err;
        console.warn(`[Pooker FHE] chain write retry ${attempt + 1}/5`, functionName, err);
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
    throw lastErr;
  });
}

export async function readMatch(matchId: bigint) {
  if (!pookerConfigured()) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  return getPookerPublicClient().readContract({
    address: POOKER_ADDRESS as Address,
    abi: POOKER_ABI,
    functionName: "matches",
    args: [matchId],
  });
}

export async function readCellHandle(matchId: bigint, cell: number): Promise<Hex> {
  if (!pookerConfigured()) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  return getPookerPublicClient().readContract({
    address: POOKER_ADDRESS as Address,
    abi: POOKER_ABI,
    functionName: "getCell",
    args: [matchId, cell],
  }) as Promise<Hex>;
}

export async function readNextMatchId(): Promise<bigint> {
  if (!pookerConfigured()) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  return getPookerPublicClient().readContract({
    address: POOKER_ADDRESS as Address,
    abi: POOKER_ABI,
    functionName: "nextMatchId",
  }) as Promise<bigint>;
}

/** Create solo FHE match (vs Computer). Returns new match id from the tx receipt. */
export async function createSoloOnchainMatch(account: Address): Promise<bigint> {
  const hash = await writeAndWait(account, "createSoloMatch", []);
  const receipt = await getPookerPublicClient().getTransactionReceipt({ hash });
  const fromEvent = matchIdFromCreateReceipt(receipt);
  if (fromEvent !== null) {
    console.log("[Pooker FHE] createSoloMatch id", fromEvent.toString());
    return fromEvent;
  }
  // Fallback only if the event was stripped — prefer next-1 after create.
  const next = await readNextMatchId();
  const fallback = next > 0n ? next - 1n : 0n;
  console.warn("[Pooker FHE] MatchCreated missing; falling back to", fallback.toString());
  return fallback;
}

export async function createOnchainMatch(account: Address): Promise<bigint> {
  const hash = await writeAndWait(account, "createMatch", []);
  const receipt = await getPookerPublicClient().getTransactionReceipt({ hash });
  const fromEvent = matchIdFromCreateReceipt(receipt);
  if (fromEvent !== null) {
    console.log("[Pooker FHE] createMatch id", fromEvent.toString());
    return fromEvent;
  }
  const next = await readNextMatchId();
  return next > 0n ? next - 1n : 0n;
}

export async function joinOnchainMatch(account: Address, matchId: bigint): Promise<Hex> {
  return writeAndWait(account, "joinMatch", [matchId]);
}

export async function encryptPieces(
  pieces: number[],
  userAddress: Address,
): Promise<{ handles: Hex[]; inputProof: Hex }> {
  if (!pookerConfigured()) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  console.log("[Pooker FHE] ENCRYPT start", { count: pieces.length, pieces, user: userAddress });
  const t0 = performance.now();
  const sdk = await getPookerSdk();
  const { encryptedValues, inputProof } = await sdk.encrypt({
    values: pieces.map((p) => ({ type: "euint8" as const, value: BigInt(p) })),
    contractAddress: POOKER_ADDRESS as Address,
    userAddress,
  });
  const handles = [...encryptedValues] as Hex[];
  console.log("[Pooker FHE] ENCRYPT done", {
    ms: Math.round(performance.now() - t0),
    handles: handles.map((h) => `${h.slice(0, 10)}…`),
    proofBytes: inputProof.length,
  });
  return { handles, inputProof };
}

/** Collect occupied cells to seal. */
export function occupiedSealEntries(cells: Uint8Array | number[]): { cell: number; piece: number }[] {
  const entries: { cell: number; piece: number }[] = [];
  for (let i = 0; i < cells.length; i++) {
    const piece = cells[i]!;
    if (piece === 0) continue;
    entries.push({ cell: i, piece });
  }
  return entries;
}

/**
 * Encrypt the army in the browser (no chain). Call while createSoloMatch runs
 * so the board is ready to seal the moment the match exists.
 */
export async function encryptBoardPayload(
  account: Address,
  cells: Uint8Array | number[],
  onProgress?: (label: string) => void,
): Promise<{ cells: number[]; handles: Hex[]; inputProof: Hex; total: number }[]> {
  const entries = occupiedSealEntries(cells);
  console.log("[Pooker FHE] ENCRYPT board payload", { pieces: entries.length, account });
  const batches: { cells: number[]; handles: Hex[]; inputProof: Hex; total: number }[] = [];
  for (let i = 0; i < entries.length; i += SEAL_CHUNK) {
    const chunk = entries.slice(i, i + SEAL_CHUNK);
    onProgress?.(`Encrypting ${Math.min(i + chunk.length, entries.length)}/${entries.length} pieces…`);
    const { handles, inputProof } = await encryptPieces(
      chunk.map((e) => e.piece),
      account,
    );
    batches.push({
      cells: chunk.map((e) => e.cell),
      handles,
      inputProof,
      total: entries.length,
    });
  }
  console.log("[Pooker FHE] ENCRYPT board batches ready", { batches: batches.length, pieces: entries.length });
  return batches;
}

/** Push already-encrypted batches on-chain (fast path after parallel encrypt). */
export async function submitSealedBatches(
  account: Address,
  matchId: bigint,
  batches: { cells: number[]; handles: Hex[]; inputProof: Hex; total: number }[],
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  let done = 0;
  const total = batches[0]?.total ?? 0;
  for (const batch of batches) {
    console.log("[Pooker FHE] SEAL on-chain", { matchId: matchId.toString(), cells: batch.cells.length });
    await writeAndWait(account, "sealCells", [matchId, batch.cells, batch.handles, batch.inputProof]);
    done += batch.cells.length;
    onProgress?.(done, total || done);
  }
  console.log("[Pooker FHE] SEAL complete", { matchId: matchId.toString(), pieces: done });
}

/** Seal occupied cells (encrypt + submit). Prefer encryptBoardPayload + submit for parallel UX. */
export async function sealBoardCells(
  account: Address,
  matchId: bigint,
  cells: Uint8Array | number[],
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const batches = await encryptBoardPayload(account, cells, (label) => {
    const m = /Encrypting (\d+)\/(\d+)/.exec(label);
    if (m) onProgress?.(Number(m[1]), Number(m[2]));
  });
  await submitSealedBatches(account, matchId, batches, onProgress);
}

/** Warm Zama SDK + wallet so the first lock feels instant. */
export async function warmPookerFhe(): Promise<void> {
  if (!pookerConfigured() || typeof window === "undefined") return;
  await getPookerSdk();
}

export async function markBoardSealed(account: Address, matchId: bigint): Promise<Hex> {
  return writeAndWait(account, "markBoardSealed", [matchId]);
}

export async function openVisionBatch(account: Address, matchId: bigint, cells: number[]): Promise<Hex | null> {
  if (cells.length === 0) return null;
  return writeAndWait(account, "openVisionBatch", [matchId, cells]);
}

export async function peekBattleLine(account: Address, matchId: bigint): Promise<Hex> {
  return writeAndWait(account, "peekBattleLine", [matchId]);
}

let peekMoveTrailDeployed: boolean | null = null;

async function hasPeekMoveTrailOnchain(): Promise<boolean> {
  if (peekMoveTrailDeployed !== null) return peekMoveTrailDeployed;
  const code = await getPookerPublicClient().getBytecode({ address: POOKER_ADDRESS as Address });
  // peekMoveTrail(uint256,uint8[]) selector 0x7d918c7d — missing on older Sepolia deploys.
  peekMoveTrailDeployed = Boolean(code && code.toLowerCase().includes("7d918c7d"));
  console.log("[Pooker FHE] peekMoveTrail deployed?", peekMoveTrailDeployed);
  return peekMoveTrailDeployed;
}

/**
 * Allow decrypt on last-move trail cells.
 * New bytecode: payable peekMoveTrail + PEEK_FEE.
 * Current Sepolia 0x00B217… still only has openVisionBatch / peekBattleLine — use openVisionBatch.
 */
export async function peekMoveTrail(
  account: Address,
  matchId: bigint,
  cells: number[],
  feeWei: bigint,
): Promise<Hex> {
  if (!pookerConfigured()) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  await flushPookerMoveSeals();
  const trail = await preparePeekTrailCells(matchId, cells);
  if (trail.length === 0) {
    throw new Error(
      "Peek waiting on move encrypt — last-move squares are not on-chain yet. Wait a few seconds and Peek again.",
    );
  }
  console.log("[Pooker FHE] PEEK move trail", {
    matchId: matchId.toString(),
    requested: cells,
    trail,
    feeWei: feeWei.toString(),
  });
  try {
    const usePayable = await hasPeekMoveTrailOnchain();
    if (usePayable) {
      const hash = await writeAndWait(account, "peekMoveTrail", [matchId, trail], feeWei);
      console.log("[Pooker FHE] PEEK sealed (payable)", { tx: hash, trail });
      return hash;
    }
    console.warn(
      "[Pooker FHE] Deployed contract has no peekMoveTrail — allowing trail via openVisionBatch (redeploy Pooker.sol to collect PEEK_FEE).",
    );
    const hash = await writeAndWait(account, "openVisionBatch", [matchId, trail]);
    console.log("[Pooker FHE] PEEK sealed (openVisionBatch fallback)", { tx: hash, trail });
    return hash;
  } catch (err) {
    throw new Error(explainPeekRevert(err));
  }
}

export async function applyEncryptedMove(args: {
  account: Address;
  matchId: bigint;
  from: number;
  to: number;
  capture: number | null;
  pieceFrom: number;
  pieceTo: number;
  pieceCapture: number;
}): Promise<Hex> {
  console.log("[Pooker FHE] ENCRYPT move", {
    matchId: args.matchId.toString(),
    from: args.from,
    to: args.to,
    capture: args.capture,
    pieceTo: args.pieceTo,
  });
  const { handles, inputProof } = await encryptPieces(
    [args.pieceFrom, args.pieceTo, args.pieceCapture],
    args.account,
  );
  const hash = await writeAndWait(args.account, "applyMove", [
    args.matchId,
    args.from,
    args.to,
    args.capture ?? NO_CAPTURE,
    handles[0],
    handles[1],
    handles[2],
    inputProof,
  ]);
  console.log("[Pooker FHE] ENCRYPT move sealed on-chain", { tx: hash });
  return hash;
}

/** Fire-and-forget move seal — never blocks the board UI; hops stay ordered. */
let moveSealTail: Promise<void> = Promise.resolve();

export function queueEncryptedMove(args: Parameters<typeof applyEncryptedMove>[0]): void {
  moveSealTail = moveSealTail
    .then(() => applyEncryptedMove(args))
    .then(
      () => undefined,
      (err) => {
        console.warn("[Pooker FHE] background move encrypt failed", err);
      },
    );
}

/** Wait until queued background applyMove seals finish (Peek needs those handles). */
export async function flushPookerMoveSeals(): Promise<void> {
  console.log("[Pooker FHE] waiting for background move seals…");
  await moveSealTail;
  console.log("[Pooker FHE] background move seals idle");
}

const ZERO_HANDLE =
  "0x0000000000000000000000000000000000000000000000000000000000000000" as Hex;

/**
 * Contract peekMoveTrail allows 1–3 cells and FHE.allow reverts on never-sealed empties.
 * Keep ≤3 cells that already have on-chain handles (usually after applyMove landed).
 */
export async function preparePeekTrailCells(
  matchId: bigint,
  cells: number[],
): Promise<number[]> {
  const unique = [...new Set(cells.filter((c) => c >= 0 && c < 64))];
  // Prefer the latest hop squares when a multi-jump trail exceeds the on-chain max.
  const capped = unique.length <= 3 ? unique : unique.slice(-3);
  const ready: number[] = [];
  for (const cell of capped) {
    const handle = await readCellHandle(matchId, cell);
    if (handle && handle !== ZERO_HANDLE) ready.push(cell);
  }
  console.log("[Pooker FHE] PEEK trail prepare", {
    matchId: matchId.toString(),
    requested: unique,
    capped,
    ready,
  });
  return ready;
}

export function explainPeekRevert(err: unknown): string {
  const text = txErrorText(err);
  if (/unsealed/i.test(text)) return "Board is not sealed on-chain yet.";
  if (/\bfee\b/i.test(text)) return "Peek needs at least 0.0005 Sepolia ETH attached.";
  if (/\blen\b/i.test(text)) return "Peek trail must be 1–3 cells (multi-jumps are capped on-chain).";
  if (/\bseat\b/i.test(text)) return "This wallet is not seated in that match.";
  if (/\bcell\b/i.test(text)) return "Peek cell index out of range.";
  if (/FHE\.allow|allow\(|execution reverted|reverted/i.test(text)) {
    return "Peek reverted — usually the move encrypt is still syncing, or a trail square was never sealed. Wait for background encrypt, then try again.";
  }
  return err instanceof Error ? err.message.split("\n")[0]! : String(err);
}

export async function decryptAllowedCells(
  matchId: bigint,
  cells: number[],
): Promise<Record<number, number>> {
  if (!pookerConfigured() || cells.length === 0) return {};
  console.log("[Pooker FHE] DECRYPT start", { matchId: matchId.toString(), cells: cells.length, indexes: cells });
  const t0 = performance.now();
  const sdk = await getPookerSdk();
  const inputs: { encryptedValue: Hex; contractAddress: Address; cell: number }[] = [];
  for (const cell of cells) {
    const handle = await readCellHandle(matchId, cell);
    if (!handle || handle === "0x0000000000000000000000000000000000000000000000000000000000000000") continue;
    inputs.push({ encryptedValue: handle, contractAddress: POOKER_ADDRESS as Address, cell });
  }
  if (inputs.length === 0) {
    console.log("[Pooker FHE] DECRYPT skip — no handles");
    return {};
  }
  try {
    const values = await sdk.decryption.decryptValues(
      inputs.map(({ encryptedValue, contractAddress }) => ({ encryptedValue, contractAddress })),
    );
    const out: Record<number, number> = {};
    for (const { encryptedValue, cell } of inputs) {
      const clear = values[encryptedValue];
      if (typeof clear === "bigint") out[cell] = Number(clear);
      else if (typeof clear === "number") out[cell] = clear;
    }
    console.log("[Pooker FHE] DECRYPT done", {
      ms: Math.round(performance.now() - t0),
      opened: Object.keys(out).length,
      sample: Object.entries(out).slice(0, 8),
    });
    return out;
  } catch (err) {
    console.warn("[Pooker FHE] DECRYPT failed", err);
    return {};
  }
}

/** Cells the viewer may decrypt (whatever fog view currently shows). */
export function visionCellIndexes(_plaintext: Uint8Array | number[], fogged: Uint8Array | number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < fogged.length; i++) {
    if ((fogged[i] ?? 0) !== 0) out.push(i);
  }
  return out;
}
