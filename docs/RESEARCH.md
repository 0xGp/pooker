# Pooker research

**Focus:** only Pooker — entertainment, the future of confidential games, and how this helps the Zama ecosystem.  
Not Seedrush vaults, not other Season 5 lanes.

---

## 1. What Pooker is (entertainment first)

Pooker is **fog-of-war checkers**: you always see your Gold army; far Gray pieces stay hidden until contact — or until you **Peek**.

That incomplete information is the fun:

- Every advance is a bet: walk into empty fog, or into an ambush.
- Kings that fly any diagonal raise the stakes once the board opens.
- **Peek** is a drama beat: pay a little (coins in practice, Sepolia ETH on-chain), yellow glow on their **last move trail** (`from` / `to` / capture), and they know you looked.

Judges and players should feel a 3-minute story without a tutorial wall:

**Hide → get close → see → yellow Peek glow → jump.**

If the board were fully public, that story dies. Entertainment and confidentiality are the same product.

---

## 2. Why confidential games matter

Transparent chains make most “hidden” games fake: anyone can read state from an explorer. Players stop trusting the fog; the genre collapses into “frontend cosplay.”

**Confidential compute** (Zama FHEVM) lets the far army live on-chain as locked values (`euint8`) while the browser only opens cells the rules allow. The litmus is blunt:

> If a public explorer showed every enemy piece, Pooker would not exist.

That litmus is the research thesis for Season 5 confidential gaming: **privacy is the mechanic**, not a skin.

### Near future of the genre

| Wave | What players feel | What FHE enables |
| --- | --- | --- |
| Now | Fog draughts, Peek as paid vision | Seal board, ACL vision, payable Peek |
| Next | Ranked hidden games, small confidential stakes | Encrypted stakes / cUSDT without dumping boards |
| Later | Spectators see outcomes, not secrets | Selective decrypt for reveals, not live dumps |

Pooker is a **demo of wave one** that still plays like a board game, not a cryptography whiteboard.

---

## 3. How Pooker benefits the Zama ecosystem

1. **Clear litmus for FHE gaming** — one sentence anyone can test: explorer must not dump the far army.  
2. **Full stack showcase** — Solidity (`Pooker.sol`) + `@zama-fhe/sdk` encrypt/decrypt + Relayer ACL + Sepolia.  
3. **Human demo path** — seal → private ready → move → yellow Peek → notify. Fits a livestream or judge booth.  
4. **Wallet UX on testnet** — connect MetaMask or system wallet with silent gas sponsor, so judges are not blocked by faucet friction.  
5. **Composable pattern** — seal / allow / peek-fee / background reseal can be copied by other confidential games without inventing a new trust model.

Zama wins when confidential apps are **playable and memorable**. Pooker aims at that: entertainment that only works because the board stays encrypted.

---

## 4. How a game is played (24 pieces + one input proof)

Opening board is **24 pieces**, all men, on the dark squares of an 8×8 board:

| Army | Count | Rows | Code |
| --- | --- | --- | --- |
| Gray (P2 / computer) | **12** | top 3 | `3` man, `4` after king |
| Gold (you / P1) | **12** | bottom 3 | `1` man, `2` after king |
| Empty | 40 | middle + light squares | `0` (not sealed) |

Only those **24 occupied cells** go on-chain. `SEAL_CHUNK = 24`, so the whole army is **one** `sdk.encrypt` call:

1. Browser encrypts 24 `euint8` piece codes for this wallet and the Pooker contract.
2. The SDK returns 24 ciphertext handles **and one `inputProof`** (ZK proof bound to that user + contract).
3. `sealCells(matchId, cells[24], handles[24], inputProof)` — Solidity `FHE.fromExternal` checks the proof, then `allowThis` + `allow(sealer)`.
4. `markBoardSealed` — play UI opens only after this. An explorer sees handles, not the 24 codes.

A later move reseals at most three cells (from / to / capture) with **its own** input proof via `applyMove`. Peek does not re-encrypt; it pays `0.0005 ETH` and `FHE.allow`s the last-move trail.

| When | What | Why |
| --- | --- | --- |
| Match start | Encrypt all **24** pieces + one input proof | World cannot read who sits where |
| Contact / own army | Decrypt allowed cells in **your** browser | You can play |
| Peek | Decrypt **last-move trail** only; yellow glow | Paid reconnaissance; opponent notified |
| Moves | UI first; chain sync in background | Fun stays snappy; chain stays private |

**Judge path:** How to play (5 steps) → Choose table → vs Computer (encrypt 24, then play) or Practice (same rules, live table). **🐦 Join as guest** maps onto an **active** Computer or PvP table (both armies) and chats as **Guest #N** in a gallery players never see — if none are live, the board shows **No games are available** after assemble. Practice teaches the rules; encrypted tables prove the litmus.

---

## 5. Screens & proof points

| Asset | Use |
| --- | --- |
| `docs/assets/howto/01-your-board.png` … `05-win.png` | How to play steps 1–5 (live capture) |
| `docs/assets/howto/06-choose-table.png` | Modes incl. 🐦 Join as guest |
| `docs/assets/howto/07-practice-board.png` | Fog board — 12 Gold visible, Gray hidden |
| `docs/assets/howto/pooker-how-it-works-30s.mp4` | ~30s slideshow of the above |
| `docs/assets/pooker-ui.png` | Live board / product shot |
| `docs/assets/pooker-peek-glow.jpg` | Peek yellow-trail showcase (welcome modal) |
| `docs/FRONTEND.md` | UI flows |
| `docs/ARCHITECTURE.md` §8 | Encrypt → play → Peek diagrams |
| `docs/POOKER.md` | Scope + FHE map |

Welcome modal in the app uses these visuals so a new player **sees** hidden pieces and Peek glow before they play.

---

## 6. Open research questions (Pooker-only)

- Best Peek price (0.0005 ETH vs chips vs later cUSDT) for deterrence without killing play.  
- Friend PvP move sync without re-leaking fog.  
- Spectator mode that never receives enemy ACL.  
- Whether multi-jump Peeks should light the whole jump path or only the last step.

Until those land, ship the core: **encrypted board, contact vision, yellow last-move Peek, entertainment-first UI.**
