/**
 * Demo: createSoloMatch → encrypt/seal pieces → markBoardSealed → peekBattleLine
 * Uses @zama-fhe/sdk node transport + deployer key (Sepolia).
 *
 *   POOKER_DEPLOYER_PRIVATE_KEY=0x... pnpm exec tsx scripts/demo-fhe-seal.ts
 */
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { sepolia as sepoliaFhe, type FheChain } from "@zama-fhe/sdk/chains";
import { createConfig } from "@zama-fhe/sdk/viem";
import { node } from "@zama-fhe/sdk/node";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { ciphercheck } from "@skill-arena/engine";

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

const ABI = parseAbi([
  "function createSoloMatch() returns (uint256)",
  "function sealCells(uint256 matchId, uint8[] cells, bytes32[] values, bytes inputProof)",
  "function markBoardSealed(uint256 matchId)",
  "function openVisionBatch(uint256 matchId, uint8[] cells)",
  "function peekBattleLine(uint256 matchId)",
  "function nextMatchId() view returns (uint256)",
  "function getCell(uint256 matchId, uint8 cell) view returns (bytes32)",
]);

async function main() {
  if (!POOKER || !/^0x[a-fA-F0-9]{40}$/.test(POOKER)) throw new Error("Set NEXT_PUBLIC_POOKER_ADDRESS");
  if (!PK) throw new Error("Set POOKER_DEPLOYER_PRIVATE_KEY");

  const account = privateKeyToAccount(PK);
  console.log("Deployer/player:", account.address);
  console.log("Pooker contract:", POOKER);
  console.log("RPC:", RPC);

  const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC) });
  const walletClient = createWalletClient({
    account,
    chain: sepolia,
    transport: http(RPC),
  });

  const chain = {
    ...sepoliaFhe,
    network: RPC,
  } as const satisfies FheChain;

  const sdk = new ZamaSDK(
    createConfig({
      chains: [chain],
      publicClient,
      walletClient,
      storage: memoryStorage,
      relayers: { [chain.id]: node() },
    }),
  );

  const match = ciphercheck.CiphercheckMatch.start();
  const cells = match.state.cells;
  const occupied: { cell: number; piece: number }[] = [];
  for (let i = 0; i < cells.length; i++) {
    if (cells[i]!) occupied.push({ cell: i, piece: cells[i]! });
  }
  console.log(`Board setup: ${occupied.length} pieces to seal`);

  const before = (await publicClient.readContract({
    address: POOKER,
    abi: ABI,
    functionName: "nextMatchId",
  })) as bigint;

  console.log("1) createSoloMatch…");
  let hash = await walletClient.writeContract({
    address: POOKER,
    abi: ABI,
    functionName: "createSoloMatch",
  });
  await publicClient.waitForTransactionReceipt({ hash });
  const matchId = before;
  console.log("   matchId =", matchId.toString(), "tx", hash);

  const CHUNK = 8;
  console.log("2) Relayer encrypt + sealCells…");
  for (let i = 0; i < occupied.length; i += CHUNK) {
    const chunk = occupied.slice(i, i + CHUNK);
    const { encryptedValues, inputProof } = await sdk.encrypt({
      values: chunk.map((e) => ({ type: "euint8" as const, value: BigInt(e.piece) })),
      contractAddress: POOKER,
      userAddress: account.address,
    });
    hash = await walletClient.writeContract({
      address: POOKER,
      abi: ABI,
      functionName: "sealCells",
      args: [matchId, chunk.map((e) => e.cell), encryptedValues, inputProof],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log(`   sealed ${Math.min(i + CHUNK, occupied.length)}/${occupied.length}`);
  }

  console.log("3) markBoardSealed…");
  hash = await walletClient.writeContract({
    address: POOKER,
    abi: ABI,
    functionName: "markBoardSealed",
    args: [matchId],
  });
  await publicClient.waitForTransactionReceipt({ hash });

  const fog = match.visibleFor("player");
  const vision: number[] = [];
  for (let i = 0; i < fog.length; i++) if (fog[i]) vision.push(i);

  console.log("4) openVisionBatch (own/contact cells)…", vision.length, "cells");
  hash = await walletClient.writeContract({
    address: POOKER,
    abi: ABI,
    functionName: "openVisionBatch",
    args: [matchId, vision],
  });
  await publicClient.waitForTransactionReceipt({ hash });

  console.log("5) Relayer userDecrypt allowed cells…");
  const handles = [];
  for (const cell of vision) {
    const h = (await publicClient.readContract({
      address: POOKER,
      abi: ABI,
      functionName: "getCell",
      args: [matchId, cell],
    })) as Hex;
    handles.push({ encryptedValue: h, contractAddress: POOKER, cell });
  }
  const clear = await sdk.decryption.decryptValues(
    handles.map(({ encryptedValue, contractAddress }) => ({ encryptedValue, contractAddress })),
  );
  let gold = 0;
  let gray = 0;
  for (const { encryptedValue, cell } of handles) {
    const v = Number(clear[encryptedValue] ?? 0n);
    if (v === 1 || v === 2) gold++;
    if (v === 3 || v === 4) gray++;
    void cell;
  }
  console.log(`   decrypted vision: ${gold} gold, ${gray} gray visible (far army stays ciphertext)`);

  console.log("6) peekBattleLine (ACL mid rows)…");
  hash = await walletClient.writeContract({
    address: POOKER,
    abi: ABI,
    functionName: "peekBattleLine",
    args: [matchId],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  console.log("   Peek ACL on — middle rows 3–4 allowed for this wallet");

  console.log("\nDONE");
  console.log("Contract:", POOKER);
  console.log("Match:", matchId.toString());
  console.log("Explorer: https://sepolia.etherscan.io/address/" + POOKER);

  sdk.dispose();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
