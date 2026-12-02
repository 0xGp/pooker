# Pooker

**One-liner:** Fog-of-war checkers — far pieces stay hidden until you get close, or you **Peek** their last move trail.

**Advice (Chris):** don’t complicate. Core game E2E + Zama contract + frontend intact. Cut the rest.

## Scope (locked)

| In | Out (for submit) |
| --- | --- |
| Play fog draughts | Random queue as hero feature |
| vs Computer **or** simple 2-player | Stakes / betting markets |
| Encrypted board + `FHE.allow` vision | Whisper / chat as FHE product |
| Peek last-move trail (yellow glow) | Middle-row / battle-line Peek |
| Practice Peek = coins · on-chain Peek = Sepolia fee | Guest influence / multi games |
| Sepolia round + Relayer decrypt | Six parallel game lanes |

**Litmus:** if the explorer showed every enemy piece, Pooker would not exist.

## How FHE is used (intent → ship)

1. **Seal** — **24** opening pieces (12 Gold + 12 Gray) as `euint8`. One `sdk.encrypt` returns 24 handles + **one `inputProof`**. `sealCells` → `FHE.fromExternal`. Nobody decrypts the far army by default.  
2. **Vision** — after contact, `FHE.allow(cell, seat)` so only that player’s Relayer can user-decrypt.  
3. **Peek** — pay to allow decrypt on the **opponent’s last move trail** (`from` / `to` / capture). Cells glow yellow. Opponent is notified. Practice uses chips; encrypted games pay `PEEK_FEE` (0.0005 ETH) via `peekMoveTrail`.  
4. **Move update** — UI moves instantly; chain reseal can sync in the background.

Frontend (`@zama-fhe/sdk`): `encrypt` euint8 inputs → contract → `decryption.decryptValues` only on **allowed** handles → paint fog board.

**Env (Ethereum Sepolia):** `NEXT_PUBLIC_POOKER_ADDRESS`, `NEXT_PUBLIC_SEPOLIA_RPC`, optional `NEXT_PUBLIC_ZAMA_RELAYER_URL` (default `https://relayer.testnet.zama.org`).

**System wallet gas:** put `POOKER_DEPLOYER_PRIVATE_KEY` in `apps/web/.env.local` (server-only). When the app creates a player wallet, `POST /api/pooker/gas` tops it up from that key so the user never sees a faucet. Keep Sepolia ETH on the deployer (gas + Peek fees).

## Play (product)

1. Connect MetaMask **or** let the system create a wallet.  
2. Choose table (vs Computer / random / friend) — board **encrypts before** the play UI opens.  
3. Tap piece → glow square; jumps forced; kings fly any diagonal.  
4. Far enemies hidden until contact.  
5. **Peek** after they move: yellow trail on their last cells (coins or Sepolia).  
6. Win = capture or trap the other side.  
7. **🐦 Guest** — bird’s-eye any **active** Practice/Computer or filled PvP table (both armies + Guest #N gallery). If nothing is active, the board assembles then shows **No games are available**.

## Repo map

| Path | Role |
| --- | --- |
| `fhe/contracts/Pooker.sol` | Zama FHEVM board + vision + `peekMoveTrail` |
| `apps/web` | Live UI + Relayer client (`lib/pooker-fhe.ts`) |
| `packages/engine` | Local rules / fog / last-move Peek |
| `docs/FRONTEND.md` | UI flows + Peek UX |
| `docs/ARCHITECTURE.md` | Diagrams including Peek |

Internal engine id remains `ciphercheck`.
