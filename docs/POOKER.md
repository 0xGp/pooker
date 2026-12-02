# Pooker

**One-liner:** Fog-of-war checkers — far pieces stay hidden until you get close (or Peek).

**Advice (Chris):** don’t complicate. Core game E2E + Zama contract + frontend intact. Cut the rest.

## Scope (locked)

| In | Out (for submit) |
| --- | --- |
| Play fog draughts | Random queue as hero feature |
| vs Computer **or** simple 2-player | Stakes / betting markets |
| Encrypted board + `FHE.allow` vision | Whisper / chat as FHE product |
| Optional Peek → temporary allow | Guest influence / multi games |
| Sepolia round + Relayer decrypt | Six parallel game lanes |

**Litmus:** if the explorer showed every enemy piece, Pooker would not exist.

## How FHE is used (intent → ship)

1. **Seal** — each cell’s piece code is `euint8` (`FHE.fromExternal`). Nobody decrypts the far army by default.  
2. **Vision** — after a move / contact, `FHE.allow(cell, seat)` so only that player’s Relayer can user-decrypt.  
3. **Peek** — allow mid-board rows for one turn; notify the table (money → cUSDT later, not required for first E2E).  
4. **Move update** — clear/set encrypted cells under ACL; capture uses `FHE.ne` occupancy when needed.

Frontend (`@zama-fhe/sdk`): `encrypt` euint8 inputs → contract → `decryption.decryptValues` only on **allowed** handles → paint fog board.

**Env (Ethereum Sepolia):** `NEXT_PUBLIC_POOKER_ADDRESS`, `NEXT_PUBLIC_SEPOLIA_RPC`, optional `NEXT_PUBLIC_ZAMA_RELAYER_URL` (default `https://relayer.testnet.zama.org`).

**System wallet gas:** put `POOKER_DEPLOYER_PRIVATE_KEY` in `apps/web/.env.local` (server-only). When the app creates a player wallet, `POST /api/pooker/gas` tops it up from that key so the user never sees a faucet. Keep Sepolia ETH on the deployer.

## Play (product)

1. Mint device name/wallet (local) or connect chain wallet for Protocol mode.  
2. vs Computer (practice) or join a 2-player match.  
3. Tap piece → glow square; jumps forced.  
4. Far enemies fogged until contact / Peek.  
5. Win = capture or trap the other side.

## Repo map

| Path | Role |
| --- | --- |
| `fhe/contracts/Pooker.sol` | Zama FHEVM board + vision + Peek |
| `apps/web` | Live UI + Relayer client (`lib/pooker-fhe.ts`) |
| `packages/engine` | Local rules / fog (practice + move legality) |

Internal engine id remains `ciphercheck`.
