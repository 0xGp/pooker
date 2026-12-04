/**
 * Deploy current Pooker.sol (with peekMoveTrail) to Sepolia.
 *
 * Prereq: compile via .fhevm-deploy hardhat project, then:
 *   POOKER_DEPLOYER_PRIVATE_KEY=0x... node fhe/scripts/deploy-pooker-sepolia.mjs
 *
 * Needs ~0.03 Sepolia ETH on the deployer (estimateGas ~13.2M).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, formatEther } from "../../apps/web/node_modules/viem/index.js";
import { privateKeyToAccount } from "../../apps/web/node_modules/viem/accounts/index.js";
import { sepolia } from "../../apps/web/node_modules/viem/chains/index.js";

const RPC = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const pk = process.env.POOKER_DEPLOYER_PRIVATE_KEY;
if (!pk) {
  console.error("Set POOKER_DEPLOYER_PRIVATE_KEY");
  process.exit(1);
}

const art = JSON.parse(
  readFileSync(new URL("../../.fhevm-deploy/artifacts/contracts/Pooker.sol/Pooker.json", import.meta.url), "utf8"),
);
const account = privateKeyToAccount(pk.startsWith("0x") ? pk : `0x${pk}`);
const transport = http(RPC);
const publicClient = createPublicClient({ chain: sepolia, transport });
const wallet = createWalletClient({ account, chain: sepolia, transport });

const bal = await publicClient.getBalance({ address: account.address });
console.log("deployer", account.address, formatEther(bal), "ETH");

const estimated = await publicClient.estimateGas({ account: account.address, data: art.bytecode });
const gas = (estimated * 120n) / 100n;
const maxFeePerGas = 2_000_000_000n;
const maxPriorityFeePerGas = 1_000_000_000n;
const need = gas * maxFeePerGas;
console.log("estimateGas", estimated.toString(), "gasLimit", gas.toString(), "needETH", formatEther(need));
if (bal < need) {
  console.error(`Need at least ${formatEther(need)} ETH on deployer. Fund then re-run.`);
  process.exit(2);
}

const hash = await wallet.deployContract({
  abi: art.abi,
  bytecode: art.bytecode,
  args: [],
  gas,
  maxFeePerGas,
  maxPriorityFeePerGas,
});
console.log("tx", hash);
const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 300_000 });
console.log("status", receipt.status, "address", receipt.contractAddress, "gasUsed", receipt.gasUsed.toString());
if (receipt.status !== "success" || !receipt.contractAddress) process.exit(1);

writeFileSync(new URL("../DEPLOYED_SEPOLIA.txt", import.meta.url), `Pooker ${receipt.contractAddress}\n`);
console.log("DEPLOYED", receipt.contractAddress);
