# Pooker

**Fog-of-war checkers on Zama FHEVM** — the far army stays encrypted on Sepolia. You only see what contact (or a paid **Peek**) allows.

Built by **[0xGp](https://github.com/0xGp)** for [Zama Season 5 · Confidential Gaming](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming).

[![Network](https://img.shields.io/badge/Network-Ethereum_Sepolia-blue)](https://sepolia.etherscan.io/address/0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194)
[![Contract](https://img.shields.io/badge/Pooker.sol-0x8e9ae2…b194-gold)](https://sepolia.etherscan.io/address/0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194)
[![FHE](https://img.shields.io/badge/FHE-Zama_FHEVM-black)](https://docs.zama.org/protocol)
[![Stack](https://img.shields.io/badge/App-Next.js_+_SQLite-informational)](#architecture)

![Pooker board](docs/assets/pooker-ui.png)

> **Litmus:** if a public explorer showed every enemy piece, **Pooker would not exist.**

Practice uses coins. Encrypted Peek pays **0.0005 Sepolia ETH** via payable `peekMoveTrail`. Not mainnet money.

**Live demo:** [https://pooker-gamma.vercel.app](https://pooker-gamma.vercel.app)

---

## Why confidential gaming?

On a normal public chain, every piece, every move, and every board cell is visible to anyone who looks. Fog-of-war checkers **cannot** exist there: the “hidden” army would already be on Etherscan.

| Public blockchain | Pooker on Zama |
| --- | --- |
| Board state readable by explorers | Occupied cells stored as `euint8` ciphertext |
| Peek is cosmetic / client-only | Peek is `FHE.allow` + Relayer decrypt of trail cells only |
| Spectators and rivals see the same dump | Players decrypt only ACL-allowed handles |
| Incomplete information is fake | Incomplete information is the product |

Season 5 asks for games that **couldn’t exist** if state were fully public — and that people want to play. Pooker is that: familiar draughts, real fog, paid reconnaissance.

---

## What you play

1. Open the app → **How to play** (5 visual steps).  
2. Table cabinet → pick a table. One **system wallet per device** (saved in the browser) handles encrypt / decrypt / Peek in the background — no MetaMask mid-game.  
3. **Encrypted** tables (vs Computer / random / friend): the board **seals before** the play UI opens.  
4. Tap **Gold** → glowing square. Jumps forced. Kings fly any diagonal. Turn banner sits **on top of the board** and highlights when it’s your turn.  
5. Far **Gray** stays hidden until contact — or **Peek** their last move trail (yellow glow; they get notified).  
6. Right panel **Captures**: Gray pieces you take and Gold pieces the opponent takes.  
7. Optional **🐦 Guest**: bird’s-eye an **active** Computer or filled PvP table. If none are live → board assembles, then **No games are available**.  
8. Random **Audius** bed music while you play (Music on/off · Now playing strip).

---

## Product features (UX)

| Feature | What judges / players see |
| --- | --- |
| Cabinet | Choose table · Wallet header copies address + Google Sepolia faucet when gas is low |
| System wallet | One key per device in `localStorage` — encrypt / decrypt / Peek run in the background |
| Gas sponsor | Server tops up low balances from `POOKER_DEPLOYER_PRIVATE_KEY` (`POST /api/pooker/gas`, ~0.02 ETH) |
| Turn banner | Attached to the top of the board; pulsing green **Your turn** |
| Captures tray | Right pane shows taken Gray / taken Gold piece chips |
| Guest watch | Active cpu/pvp only · assemble anim · empty-state overlay |
| Gallery chat | Guest #N · realtime · players never see it |
| Bed music | [Audius](https://docs.audius.co/api/) trending genres shuffled in-match (`lib/pooker-music.ts`) |
| End splash | 2D CRT win / defeat sprites on the board (players + bird’s-eye) |

| How to play | Peek (yellow trail) |
| --- | --- |
| ![How to play board](docs/assets/howto/01-your-board.png) | ![Peek glow](docs/assets/pooker-peek-glow.jpg) |

| Lock / encrypt | Fog in practice |
| --- | --- |
| ![Encrypt lock](docs/assets/howto/03-lock.png) | ![Practice fog](docs/assets/howto/07-practice-board.png) |

---

## How Zama is used

Only the **24 opening pieces** (12 Gold + 12 Gray) are sealed. Empty squares are not encrypted.

```mermaid
flowchart LR
  subgraph Browser["Frontend · @zama-fhe/sdk"]
    A[encrypt 24 × euint8]
    B[one inputProof]
    C[decryptValues · ACL only]
  end

  subgraph Chain["Pooker.sol · Sepolia FHEVM"]
    D[sealCells · FHE.fromExternal]
    E[FHE.allowThis + allow sealer]
    F[openVisionBatch / peekMoveTrail]
  end

  subgraph Relayer["Zama Relayer"]
    G[userDecrypt allowed handles]
  end

  A --> B --> D --> E
  F --> G --> C
```

| Step | On-chain / SDK | What stays private |
| --- | --- | --- |
| **Seal** | `sdk.encrypt` → `sealCells` → `FHE.fromExternal` | Piece codes on every dark square |
| **Vision** | `openVisionBatch` → `FHE.allow(cell, seat)` | Far army until contact |
| **Peek** | payable `peekMoveTrail` (`PEEK_FEE`) → allow trail cells | Only last `from` / `to` / capture |
| **Move** | UI first; background `applyMove` reseal | Updated cells stay ciphertext |
| **Paint** | `decryption.decryptValues` in the browser | Explorer still cannot dump the army |

Contract helpers live in [`fhe/contracts/Pooker.sol`](fhe/contracts/Pooker.sol) and [`apps/web/lib/pooker-fhe.ts`](apps/web/lib/pooker-fhe.ts).

```mermaid
sequenceDiagram
  autonumber
  actor P as Player
  participant UI as PookerConfidential
  participant SDK as @zama-fhe/sdk
  participant C as Pooker.sol
  participant R as Relayer

  P->>UI: Choose encrypted table
  UI->>SDK: encrypt 24 piece codes
  UI->>C: createSoloMatch / createMatch
  UI->>C: sealCells(cells, handles, inputProof)
  UI->>UI: Board encrypted · private · ready

  P->>UI: Move
  UI-->>P: Instant fog board
  UI--)C: background applyMove reseal

  P->>UI: Peek last-move trail
  UI->>C: peekMoveTrail + 0.0005 ETH
  UI->>R: decrypt allowed trail handles
  UI-->>P: Yellow glow on those cells only
```

---

## Architecture

Three layers. Confidentiality lives on **chain + Relayer**; fun UX lives in the **Next app**; live practice / guests use a small **SQLite** backend.

```mermaid
flowchart TB
  subgraph FE["Frontend · apps/web"]
    UI[PookerConfidential.tsx]
    CSS[ciphercheck.css]
    FHE[pooker-fhe.ts]
    API[cc-api.ts]
  end

  subgraph BE["Backend · apps/web/server"]
    MP[ciphercheck-match.ts]
    DB[(SQLite · seats · chat · guests)]
    SSE[SSE match events]
  end

  subgraph BC["Blockchain · Ethereum Sepolia"]
    SOL[Pooker.sol]
    ZAMA[Zama FHEVM + Relayer]
  end

  UI --> FHE --> SOL
  FHE --> ZAMA
  UI --> API --> MP --> DB
  MP --> SSE --> UI
  SOL --> ZAMA
```

| Layer | Path | Role |
| --- | --- | --- |
| **Frontend** | `apps/web/components/ciphercheck/` | Cabinet tabs, fog board, Peek, captures, guest assemble |
| **FHE client** | `apps/web/lib/pooker-fhe.ts` | Encrypt, seal, Peek fee, decrypt allowed cells |
| **Music** | `apps/web/lib/pooker-music.ts` | Random Audius streams while playing |
| **Engine** | `packages/engine` | Local draughts rules, fog, last-move Peek cells |
| **Backend** | `apps/web/server/` | Practice/PvP, Guest #N, gallery, active watch, capture counts |
| **Contract** | `fhe/contracts/Pooker.sol` | `euint8` board, ACL vision, payable Peek |
| **Docs** | `docs/` | Judge narrative, diagrams, submission pack |

### Features mapped to confidentiality

| Feature | Public chain problem | Pooker answer |
| --- | --- | --- |
| Hidden enemy army | Explorer dumps every piece | Sealed `euint8` + ACL |
| Contact vision | Must publish board to “reveal” | `FHE.allow` per cell |
| Peek last move | Fake fog / honor system | Paid `peekMoveTrail` + yellow trail decrypt |
| Encrypted vs Computer | No private state | `createSoloMatch` + seal **24** + one proof |
| Practice / guests | N/A (off-chain fun) | SQLite bird’s-eye of **active** cpu/pvp only |
| Gallery chat | Players shouldn’t see stands | Watchers-only channel · Guest #N |

---

## Deployed contract

| | |
| --- | --- |
| Network | Ethereum Sepolia |
| Address | [`0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194`](https://sepolia.etherscan.io/address/0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194) |
| Peek | Payable `peekMoveTrail` · `PEEK_FEE` = **0.0005 ETH** (on this deploy) |
| Deploy tx | [`0x2cace20c…`](https://sepolia.etherscan.io/tx/0x2cace20ccc584c59eafd430bbcea5c5ff1e59bf275c386c7741ee8d5dd822f0a) |
| Record | [`fhe/DEPLOYED_SEPOLIA.txt`](fhe/DEPLOYED_SEPOLIA.txt) |
| Demo | [https://pooker-gamma.vercel.app](https://pooker-gamma.vercel.app) |

> Earlier Sepolia address `0x00B217…` is **retired** (no `peekMoveTrail` in that bytecode). Use `0x8e9ae2…` only.

Env (see [`.env.example`](.env.example)):

```bash
NEXT_PUBLIC_POOKER_ADDRESS=0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194
NEXT_PUBLIC_SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com
# optional:
# NEXT_PUBLIC_ZAMA_RELAYER_URL=https://relayer.testnet.zama.org
# POOKER_DEPLOYER_PRIVATE_KEY=…   # server-only gas sponsor + redeploys
```

Redeploy notes: [`fhe/README.md`](fhe/README.md) · script [`fhe/scripts/deploy-pooker-sepolia.mjs`](fhe/scripts/deploy-pooker-sepolia.mjs)

---

## Quick start

```bash
pnpm install
pnpm --filter @skill-arena/web worker   # matchmaking (separate terminal)
CI=1 pnpm --filter @skill-arena/web dev # http://localhost:3000
```

```bash
pnpm --filter @skill-arena/web test     # SQLite multiplayer + guest watch
```

FHE contract notes: [`fhe/README.md`](fhe/README.md)

---

## Docs for judges

| Doc | What it covers |
| --- | --- |
| [`docs/POOKER.md`](docs/POOKER.md) | Scope, FHE map, play loop |
| [`docs/RESEARCH.md`](docs/RESEARCH.md) | Why entertainment + Zama; 24-piece seal |
| [`docs/FRONTEND.md`](docs/FRONTEND.md) | UI flows, Peek, guest bird’s-eye |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Full diagrams (encrypt → play → Peek) |
| [`docs/SUBMISSION.md`](docs/SUBMISSION.md) | Season 5 form, video script, X thread |
| [`docs/SEASON5-JUDGE-SCORECARD.md`](docs/SEASON5-JUDGE-SCORECARD.md) | Criteria checklist |
| [`docs/CIPHERCHECK.md`](docs/CIPHERCHECK.md) | Engine / multiplayer backend notes |
| [`docs/assets/howto/`](docs/assets/howto/) | How-to stills + 30s storyboard clip |

---

## Repository map

```text
apps/web/                 Next.js UI + API routes + SQLite server
  components/ciphercheck/ PookerConfidential · styles
  lib/pooker-fhe.ts       Zama SDK encrypt / decrypt / Peek
  lib/pooker-music.ts     Audius random bed music
  server/                 Matches, guests, gallery, SSE, caps
packages/engine/          Fog draughts rules
fhe/contracts/Pooker.sol  Sepolia FHEVM board
docs/                     Judge docs + assets
```

---

## Season 5 checklist

- [x] Smart contract + frontend
- [x] Encrypted board (`euint8`) + vision ACL + Peek fee on Sepolia
- [x] Clear docs + diagrams + how-to assets
- [x] Guest watch of active Computer / PvP (empty state when none)
- [x] Public demo URL (https://pooker-gamma.vercel.app)
- [ ] ≤3 min **real-person** video (see [`docs/SUBMISSION.md`](docs/SUBMISSION.md))
- [ ] X thread + form submit before **14 Dec 2026 AOE**

---

© [0xGp](https://github.com/0xGp) · Pooker · Powered by [Zama](https://www.zama.org)
