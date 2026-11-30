# Cipherfleet — Sudoku Battleship (Season 5)

**Status:** flagship Season 5 design for Zama Confidential Gaming.  
**Deadline:** 14 Dec 2026 AOE.

## Senior FHE evaluation (concurrent judgment)

### Does it meet absolute perfection?

| Bar | Verdict |
| --- | --- |
| Incomplete information (CoinGeek paradox) | **Pass.** Opponent fleet + digits stay secret; only hit/miss (and hit digit) become visible. |
| Commit-reveal insufficient | **Pass.** Mid-game shots depend on hidden board; you can lose without ever opening the full grid. |
| Season 5 confidentiality litmus | **Pass.** If the board were public on the explorer, there is no game. |
| Fairness (onchain FHE.rand / proofs) | **Pass path.** Placement and ship digits sealed under FHE; shot result via `FHE.eq` + public decrypt of a single code; optional showdown. |
| Gameplay / UX | **Pass if scoped.** Classic Battleship loop + digit clues feeding a Relic Sudoku. |
| Demo in 3 minutes | **Pass if scoped.** Place → fire → hit reveals digit → Relic Sudoku updates → gem. |
| Full gem open-world story map | **Fail for Dec 14.** Sprawling map kills polish. Story is a **3-node Relic frame**, not an RPG. |
| Absolute perfection of “Sudoku + Battleship + epic gem map” | **Not yet.** Perfection is the **focused hybrid** below. Expanding the map after the bounty is fine. |

**Concurrent judge score (projected, focused build):** competitive for top 3 if Sepolia E2E + human pitch land. Behind Kryphochroma on multiplayer card depth; **ahead** on a clearer Battleship+puzzle incomplete-info story that CoinGeek / Cryptris audiences already understand.

### How this beats a generic top-3 lane

| Rival lane | Their strength | Cipherfleet edge |
| --- | --- | --- |
| Cipher21 | Encrypted blackjack vs house | **PvP fog of war** + puzzle layer, not house dealer |
| Kryphochroma | Deep encrypted card multiplayer | Different genre: **grid war + Sudoku relic**; less crowded |
| Cipher-quiz itch.io games | Crypto as theme | Real **Zama FHEVM** privacy, not Caesar puzzles |
| Cryptris | Lattice metaphor in Tetris | Real protocol ops (`eq`, `allow`, `rand`, ERC-7984), still puzzle-legible |

### How Zama FHE is used (not metaphor)

1. **Encrypted board cells** (`euint8`): 0 = water, 1–9 = ship digit (Sudoku solution digit on that cell).
2. **Fire(x,y):** `FHE.ne(cell, 0)` → hit bit; `FHE.select` packs miss/hit code; **public decrypt only that code** (gas-constant path).
3. **On hit:** `FHE.allow(cellDigit, attacker)` so only the attacker user-decrypts the **digit clue** (not the rest of the fleet).
4. **Deal / traits:** `FHE.rand*` for match id / Relic Sudoku variant seed.
5. **Stakes:** ERC-7984 (`cUSDTMock`) private entry; settle after sink or Relic solve.
6. **ACL discipline:** `allowThis` on every stored ciphertext; never branch on plaintext of the board.

### How Battleship functions *in* the puzzle game

Battleship is not a separate minigame bolted on. It **is** the incomplete-information engine:

- **Placement** = sealing your cipher fleet (digits from a valid Sudoku solution on ship cells).
- **Shooting** = probing the opponent’s private grid.
- **Hit** = intelligence: a Sudoku clue for the Relic.
- **Win A** = sink the fleet (classic).
- **Win B** = solve the Relic Sudoku from stolen digits before they sink you (puzzle race).
- **Story** = three Relic Gems (nodes). Each node is one Cipherfleet match. Clear node → unlock next gem. No open world.

## Locked MVP (build this)

- Board: **9×9** (Sudoku-aligned).
- Ships: lengths **5, 4, 3, 3, 2** (17 cells — classic Battleship counts; digits taken from a generated Sudoku solution under those cells).
- Local engine: deterministic placement validation, fire, clue bag, Relic Sudoku check (Seedrush-style).
- Onchain: FHEVM contract mirroring fire/allow; Sepolia after Hardhat template wiring.
- UI: placement → battle → Relic panel → thin 3-gem map.
- Out of MVP: procedural open map, inventory RPG, more than 3 story nodes.

## References

- [Incomplete information games on Bitcoin (CoinGeek)](https://coingeek.com/incomplete-information-games-on-bitcoin-solving-blockchain-privacy-dilemma-using-zero-knowledge/)
- [Cryptris — Ducas / Inria](https://homepages.cwi.nl/~ducas/news_cryptris.html)
- [Zama Season 5](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)
- [FHE.rand](https://docs.zama.org/protocol/solidity-guides/smart-contract/operations/random)
- [ERC-7984](https://docs.zama.org/protocol/examples/openzeppelin-confidential-contracts/erc7984)
