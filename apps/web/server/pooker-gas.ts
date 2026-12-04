import {
  createPublicClient,
  createWalletClient,
  formatEther,
  http,
  isAddress,
  isHex,
  parseEther,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

/** Minimum Sepolia ETH before we top up a system wallet. */
const MIN_BALANCE = parseEther(process.env.POOKER_GAS_MIN_ETH || "0.005");
/** How much the sponsor sends when topping up (covers seal + a few moves). */
const TOPUP = parseEther(process.env.POOKER_GAS_TOPUP_ETH || "0.02");

const lastTopUp = new Map<string, number>();
const COOLDOWN_MS = 60_000;

function sepoliaRpc(): string {
  return (
    process.env.NEXT_PUBLIC_SEPOLIA_RPC ||
    process.env.NEXT_PUBLIC_RPC_URL ||
    process.env.RPC_URL ||
    "https://ethereum-sepolia-rpc.publicnode.com"
  );
}

function sponsorKey(): Hex | null {
  const raw = process.env.POOKER_DEPLOYER_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY;
  if (!raw || !isHex(raw) || raw.length !== 66) return null;
  return raw;
}

export type GasEnsureResult =
  | { ok: true; funded: boolean; balance: string; txHash?: string; skipped?: string }
  | { ok: false; error: string; status: number };

/**
 * Silent gas sponsor: if `to` is low on Sepolia ETH, send a top-up from
 * POOKER_DEPLOYER_PRIVATE_KEY. Key never leaves the server.
 */
export async function ensurePookerGas(toRaw: string): Promise<GasEnsureResult> {
  if (!isAddress(toRaw)) {
    return { ok: false, error: "Bad address.", status: 400 };
  }
  const to = toRaw as Address;
  const key = sponsorKey();
  if (!key) {
    return {
      ok: false,
      error: "Gas sponsor not configured (set POOKER_DEPLOYER_PRIVATE_KEY on the server).",
      status: 503,
    };
  }

  const transport = http(sepoliaRpc());
  const publicClient = createPublicClient({ chain: sepolia, transport });
  const balance = await publicClient.getBalance({ address: to });

  if (balance >= MIN_BALANCE) {
    return { ok: true, funded: false, balance: formatEther(balance), skipped: "already funded" };
  }

  const now = Date.now();
  const prev = lastTopUp.get(to.toLowerCase()) ?? 0;
  if (now - prev < COOLDOWN_MS) {
    return {
      ok: true,
      funded: false,
      balance: formatEther(balance),
      skipped: "cooldown",
    };
  }

  const account = privateKeyToAccount(key);
  const sponsorBal = await publicClient.getBalance({ address: account.address });
  if (sponsorBal < TOPUP + parseEther("0.001")) {
    return {
      ok: false,
      error: "Sponsor wallet is out of Sepolia ETH. Refill the deployer key.",
      status: 503,
    };
  }

  const wallet = createWalletClient({ account, chain: sepolia, transport });
  const txHash = await wallet.sendTransaction({
    to,
    value: TOPUP,
    chain: sepolia,
  });
  await publicClient.waitForTransactionReceipt({ hash: txHash });
  lastTopUp.set(to.toLowerCase(), now);

  const after = await publicClient.getBalance({ address: to });
  return {
    ok: true,
    funded: true,
    balance: formatEther(after),
    txHash,
  };
}
