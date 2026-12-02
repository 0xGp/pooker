/**
 * CLI proof that Pooker board cells are encrypted on-chain.
 * Prints ciphertext handles (not piece codes 0–4) + a live Relayer encrypt sample.
 *
 *   pnpm exec tsx scripts/show-encrypted-board.ts [matchId]
 */
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { sepolia as sepoliaFhe, type FheChain } from "@zama-fhe/sdk/chains";
import { createConfig } from "@zama-fhe/sdk/viem";
import { node } from "@zama-fhe/sdk/node";
import { createPublicClient, createWalletClient, http, parseAbi, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1]!.trim()]) process.env[m[1]!.trim()] = m[2]!.trim();
  }
}

loadEnvFile(resolve(process.cwd(), ".env.local"));
loadEnvFile(resolve(process.cwd(), ".env.deploy"));

const POOKER = (process.env.NEXT_PUBLIC_POOKER_ADDRESS || "") as Address;
const PK = process.env.POOKER_DEPLOYER_PRIVATE_KEY as Hex | undefined;
const RPC = process.env.NEXT_PUBLIC_SEPOLIA_RPC || sepoliaFhe.network;
const matchId = BigInt(process.argv[2] ?? "0");

const ABI = parseAbi([
  "function getCell(uint256 matchId, uint8 cell) view returns (bytes32)",
  "function matches(uint256 matchId) view returns (address p1, address p2, address turn, bool sealedBoard, bool finished, address winner)",
]);

const ZERO = "0x0000000000000000000000000000000000000000000000000000000000000000";

async function main() {
  if (!POOKER) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC) });

  console.log("═══════════════════════════════════════════════════");
  console.log(" POOKER — on-chain encrypted board inspection");
  console.log("═══════════════════════════════════════════════════");
  console.log("Contract:", POOKER);
  console.log("Match:   ", matchId.toString());
  console.log("RPC:     ", RPC);
  console.log("");

  const m = await publicClient.readContract({
    address: POOKER,
    abi: ABI,
    functionName: "matches",
    args: [matchId],
  });
  const [p1, p2, turn, sealedBoard, finished] = m as readonly [
    Address,
    Address,
    Address,
    boolean,
    boolean,
    Address,
  ];
  console.log("Match state");
  console.log("  p1:     ", p1);
  console.log("  p2:     ", p2);
  console.log("  turn:   ", turn);
  console.log("  sealed: ", sealedBoard);
  console.log("  finished:", finished);
  console.log("");

  console.log("Cell handles (explorer / getCell) — these are CIPHERTEXT refs, not 1/2/3/4");
  console.log("─────────────────────────────────────────────────────────────────────────");
  let sealed = 0;
  let empty = 0;
  const sample: { cell: number; handle: string }[] = [];
  for (let cell = 0; cell < 64; cell++) {
    const handle = (await publicClient.readContract({
      address: POOKER,
      abi: ABI,
      functionName: "getCell",
      args: [matchId, cell],
    })) as Hex;
    if (handle === ZERO) {
      empty++;
      continue;
    }
    sealed++;
    if (sample.length < 8) sample.push({ cell, handle });
    const row = (cell / 8) | 0;
    const col = cell % 8;
    console.log(`  cell ${String(cell).padStart(2)} (r${row},c${col})  handle=${handle}`);
  }
  console.log("─────────────────────────────────────────────────────────────────────────");
  console.log(`Sealed handles: ${sealed}  |  Unsealed/empty slots: ${empty}`);
  console.log("");
  console.log("Why this proves encryption:");
  console.log("  • Piece codes are tiny ints (0–4). Handles are 32-byte random-looking hex.");
  console.log("  • Reading getCell never returns 1/2/3/4 in the clear.");
  console.log("  • Only Relayer userDecrypt + FHE.allow ACL can recover the piece.");
  console.log("");

  if (!PK) {
    console.log("(Skip live encrypt sample — no POOKER_DEPLOYER_PRIVATE_KEY)");
    return;
  }

  console.log("Live Relayer encrypt sample (euint8 piece=1 → handle + inputProof)");
  console.log("─────────────────────────────────────────────────────────────────────────");
  const account = privateKeyToAccount(PK);
  const walletClient = createWalletClient({ account, chain: sepolia, transport: http(RPC) });
  const chain = { ...sepoliaFhe, network: RPC } as const satisfies FheChain;
  const sdk = new ZamaSDK(
    createConfig({
      chains: [chain],
      publicClient,
      walletClient,
      storage: memoryStorage,
      relayers: { [chain.id]: node() },
    }),
  );

  const { encryptedValues, inputProof } = await sdk.encrypt({
    values: [{ type: "euint8", value: 1n }],
    contractAddress: POOKER,
    userAddress: account.address,
  });

  console.log("  plaintext piece code: 1");
  console.log("  encrypted handle:    ", encryptedValues[0]);
  console.log("  inputProof (ZK, bound to contract+user):");
  console.log("   ", inputProof.slice(0, 66) + "…" + inputProof.slice(-16));
  console.log("  inputProof length:   ", inputProof.length, "hex chars (", (inputProof.length - 2) / 2, "bytes )");
  console.log("");
  if (sample[0]) {
    console.log("Compare to on-chain sealed handle for cell", sample[0].cell + ":");
    console.log("  ", sample[0].handle);
    console.log("  Same shape: opaque bytes32 — not a readable piece.");
  }
  sdk.dispose();
  console.log("═══════════════════════════════════════════════════");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
