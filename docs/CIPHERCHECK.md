# Ciphercheck → **Pooker** (Season 5)

**Product name:** Pooker (see `docs/POOKER.md`).  
**Status:** Flagship fog draughts — multiplayer + Peek + chat.  
**Play:** `/`  
**Deadline:** 14 Dec 2026 AOE.

## Judge criteria → how this game scores

Official Season 5 bars ([post](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)):

| Judge bar | Ciphercheck answer |
| --- | --- |
| **Gameplay / UX** | Checkers everyone knows + fog + table chat. 3-min demo is obvious. |
| **Confidentiality design** | Enemy army stays sealed until adjacent. Optional **sealed whispers** stay sealed to recipient. Litmus: public explorer kills fog *and* private talk. |
| **Fairness** | Legal moves / forced captures enforced; optional `FHE.rand*` for seating / opening jitter. |
| **Functionality** | Mock hotseat now; Sepolia = sealed board + vision ACL + move check. |
| **Demo quality** | P1 sees fog → walks adjacent → piece appears → jump → sealed DM trash-talk. |
| **Code quality** | Engine + tests + one FHEVM module. |

**One-line for judges:** *If the explorer showed every enemy piece (and every whisper), fog multiplayer checkers would not exist.*

### What fails the bounty
Classic public checkers. Public chat-only with a fully public board. FHE as a sticker with no gameplay change.

---

## Multiplayer design

### Seats
- **P1 (amber)** and **P2 (slate)** — draughts with **flying kings** (any distance on diagonals).
- Each client only receives **their fog view** (own pieces + adjacent enemies).
- Hotseat mock now (pass the device). Real multipath: session keys + relay (no wallet popup per move).

### Turn flow
1. Active seat selects piece → legal targets (captures forced).
2. Contract (later) validates move against **encrypted occupancy** without dumping the full board.
3. Vision refresh: `FHE.allow` only newly adjacent enemy cells to that seat.
4. Other seat never sees the far army.

### Why FHE (not commit-reveal alone)
Mid-game you need **partial** reveals (adjacent only) and **legal jump proofs** without publishing every cell. Commit-reveal either leaks the whole army at open or cannot support scouting. FHE compares / selects under encryption; ACL grants tile vision per player.

| Secret | FHE op | Who decrypts |
| --- | --- | --- |
| Enemy cell occupancy | `euint8` board | Nobody by default |
| “Visible to me?” | neighborhood + `eq` / `select` | Only that seat via `FHE.allow` |
| Jump victim is enemy | encrypted check | Result bit to mover |
| Sealed whisper payload | encrypted bytes / euint pack | Recipient only |

---

## Peek spell (paid privacy) — last-move trail

**Current product:** Peek reveals the opponent’s **last move** cells (`from` / `to` / capture) with a **yellow glow**. Practice pays chips; on-chain pays Sepolia `PEEK_FEE` via `peekMoveTrail`. Middle-row “battle line” Peek is deprecated.

## Glimpse spell (legacy name in engine)

Contact fog stays **free** (walk up, see them). Separately you can buy intel:

| Spell | Cost | Effect | Social |
| --- | --- | --- | --- |
| **Glimpse** | Practice chips now → **cUSDT / ERC-7984** on Sepolia | One-turn decrypt of mid **battle line** (rows 4–5) via temporary `FHE.allow` | Table notify: “they paid to look at your line” |

Why this wins judges:
- Confidentiality shapes play (pay or scout).
- Money story matches Season 5 confidential tokens.
- Not “blind forever” — you choose when privacy money is worth a peek.
- Guests still don’t get the plaintext; only the paying seat’s ACL.

Contact reveal ≠ sell. **Glimpse is the sellable privacy product.**

## Messaging system (social table)

Two channels on the same match:

| Channel | Visibility | FHE role |
| --- | --- | --- |
| **Table chat** | Public (both seats + spectators) | None — bait, emoji, “gg” |
| **Sealed whisper** | Recipient only | Encrypt payload; `FHE.allow` to peer. Explorer cannot read. |

**Gameplay hook:** whispers can carry *bluffs* (“I’m stacked left”) without proof — fog makes lies matter. Public chat cannot prove army layout.

Season 5 money (optional Act 2): stake in **cUSDT / ERC-7984**; pot split on win. Same confidentiality story as the board.

---

## Demo script (3 minutes)

1. Open match — P1 sees amber army; far slate cells look empty (fog).  
2. Move adjacent — enemy piece **appears**.  
3. Jump capture — piece removed.  
4. Send **sealed whisper** — show UI “encrypted”; other seat reads it; note explorer cannot.  
5. One sentence litmus. End.

---

## Backend (SQLite + worker)

| Piece | Role |
| --- | --- |
| `cc_devices` | Auto wallet + name per device; export key with device secret |
| `cc_matches` / `cc_seats` | Authoritative board; fog views only to clients |
| `cc_queue` | Random online PvP matchmaking |
| `cc_chat` | Table (public) + whisper (peer-only) |
| `cc_money_intents` | Peek / stake queue → Sepolia later |
| Worker | `pnpm --filter @skill-arena/web worker` pairs queue + expires stale |

**Modes:** random PvP · invite PvP · vs Computer (house/dev wallet) · guest bird’s-eye of **active** cpu/pvp only (404 + empty board UI when none).

**Randomness:** seating uses OS CSPRNG (`randomInt`) today. On Sepolia, prefer **`FHE.rand`** for seat / first-move — unbiasable and verifiable under encryption, stronger fairness story than client `Math.random` or a trust-me server seed alone.

## Build status

- [x] Local fog engine + CPU / hotseat P2  
- [x] Clear UX + judge litmus copy  
- [x] Table chat + sealed whisper mock  
- [x] SQLite: devices, matches, seats, moves, chat, queue, money_intents  
- [x] Device register / export wallet · random queue · SSE events · worker tick  
- [x] Multiplayer backend tests (`pnpm --filter @skill-arena/web test`)  
- [ ] Wire UI to SQLite API (drop pure client hotseat for online)  
- [ ] Sepolia `Ciphercheck.sol` vision + encrypted Peek/stake 
