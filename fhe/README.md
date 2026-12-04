# Pooker FHE (Zama)

**Core only:** encrypted board + vision allow + Peek + move reseal.  
Contract: [`contracts/Pooker.sol`](contracts/Pooker.sol)

Uses **current** Zama stack:

| Layer | Package / doc |
| --- | --- |
| Solidity | `@fhevm/solidity` + `ZamaEthereumConfig` |
| Frontend | `@zama-fhe/sdk` (viem) — **not** legacy `@zama-fhe/relayer-sdk` |
| Docs | https://docs.zama.org/protocol |

## Setup (Hardhat template)

```bash
npx @fhevm/hardhat-template
# copy contracts/Pooker.sol into that project's contracts/
npx hardhat compile
npx hardhat test
npx hardhat deploy --network sepolia
```

**Live Sepolia:** `0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194` (see [`DEPLOYED_SEPOLIA.txt`](DEPLOYED_SEPOLIA.txt)) — includes payable `peekMoveTrail`.

Then in `apps/web/.env.local`:

```bash
NEXT_PUBLIC_POOKER_ADDRESS=0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194
NEXT_PUBLIC_SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com
# optional override; default Sepolia preset:
# NEXT_PUBLIC_ZAMA_RELAYER_URL=https://relayer.testnet.zama.org
```

Helper redeploy script (after Hardhat compile into `.fhevm-deploy/`): [`scripts/deploy-pooker-sepolia.mjs`](scripts/deploy-pooker-sepolia.mjs)

Install (already in web package):

```bash
pnpm --filter @skill-arena/web add @zama-fhe/sdk
```

## FHE map

| Action | Op |
| --- | --- |
| Solo match | `createSoloMatch()` (same wallet = both seats) |
| Seal cell(s) | `sealCells` · 24 opening pieces · one `inputProof` · `fromExternal` → `allowThis` + `allow(sealer)` |
| Contact / vision | `openVisionBatch` · `FHE.allow` |
| Peek last move | `peekMoveTrail(matchId, cells)` **payable** `PEEK_FEE` (0.0005 ETH) · allow `from`/`to`/capture |
| Legacy mid rows | `peekBattleLine` · cells 24–39 (deprecated) |
| Occupied? | `FHE.ne(cell, 0)` |
| Move | `applyMove` reseal from/to/capture |

UI: home page is **Confidential** (`PookerConfidential`) — Seal & play (FHE) or Practice fog (local).

Frontend helper: `apps/web/lib/pooker-fhe.ts`

- `sdk.encrypt({ values: [{ type: "euint8", value }], contractAddress, userAddress })`
- `sdk.decryption.decryptValues([{ encryptedValue, contractAddress }])`

## Litmus

If a public explorer showed every enemy piece, Pooker would not exist — only ACL-allowed handles decrypt.
