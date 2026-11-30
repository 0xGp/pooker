# Cipherops — Encrypted Mastermind + Secret Power Duels (Season 5)

**Status:** **Recommended Season 5 flagship** (spy / Mission Impossible frame).  
**Deadline:** 14 Dec 2026 AOE.  
**Loop:** Crack a sealed code → earn **hidden Power** → duel with `FHE.gt` → only the winner flag opens.

## Senior judgment (vs your own lanes)

| Contender | FHE litmus | Fun / clarity | Sepolia weight | Spy story fit | Verdict |
| --- | --- | --- | --- | --- | --- |
| **Cipherops (Mastermind + duel)** | **Excellent** — code must stay secret; hints only to solver; power hidden until duel | **Excellent** — everyone knows Mastermind | **Low–med** — 4 digits + one compare | **Best** | **Ship this** |
| Cipherdraft (sealed draft) | Excellent | Strong | Lightest | Weak (auction, not spy) | Strong backup / money demo |
| Cipherfleet (Sudoku Battleship) | Excellent | Strong | Medium–heavy | Medium | Good but heavier |
| Ciphercheck (fog checkers) | Good only as fog | Strong | Heaviest | Medium | Cut for Dec 14 |
| Classic public checkers | Fail | Strong | Easy | N/A | Do not submit |

### Your #1 Encrypted Mastermind — judge score: **Pass / top-tier**

- Rules are universal → 3-min video is easy.
- Litmus: if the code is plaintext on the explorer, there is no puzzle.
- FHE path is textbook: sealed `euint8[4]` (or packed), guess in, black/white peg counts via `eq`/`select`/`add`, **allow hints only to the solver**.
- Cost: tiny state (4 pegs), not an 8×8 fog board.
- “Fewer guesses → more Power” is a clean skill→stat bridge **if** Power is capped and grant is onchain.

### Your #4 Secret Power Duels — judge score: **Pass as Act 2, not as the whole game**

- `FHE.gt(powerA, powerB)` + publicDecrypt **winner only** is the right incomplete-info duel.
- Litmus: if Power is public, scouting kills bluff/surprise.
- Cheap: one compare per duel.
- Risk: duel alone is too thin for “fun.” It must be the **payoff** after Mastermind, not a separate product.

### Why together (your loop) — **Pass**

`Solve → hidden Power → duel` uses Zama twice for the **same reason**: secrets stay secret while rules stay verifiable. That is a cleaner Season 5 story than three unrelated demos.

### Ideas you ranked weaker — agree

| Idea | Judge |
| --- | --- |
| Sealed Riddle Vault | Mostly front-running / commit hygiene — weaker “game” |
| Dungeon Minesweeper | Board size = gas/UX pain before Dec 14 |
| Daily Puzzle + rand | Fun, but rand+daily seed is easier to get wrong under the clock |

## Spy / Mission Impossible frame (UX, not extra systems)

**Tone:** briefing → infiltrate → extract. Not an open-world RPG.

| Screen | Player language | Under the hood |
| --- | --- | --- |
| Door (2D MI HUD) | Decrypt intercepted stream (Caesar) under timer/trace | Local puzzle — opens the confidential file UI |
| Infiltrate | Peg board, guess row, sealed target | Encrypted Mastermind (Season 5 FHE core) |
| Intel | Black/white pegs only you can read | `FHE.allow` hints to solver |
| Clearance | “Power clearance: CLASSIFIED” | Encrypted Power grant |
| Duel | “Face another operative — Power classified” | `FHE.gt` → winner flag only |
| Extract | Winner takes pot / mission success | ERC-7984 confidential payout (optional MVP+) |

**UX note:** Caesar door is the Mission Impossible *flavor* (timer, trace, alphabet matrix). Zama litmus still lives in **Mastermind + Power duel**, not in Caesar alone.

Visual: dark ops briefing chrome is fine **if** it stays Seedrush-compatible or a focused ops skin — still: one composition, seal/flip verbs, no ciphertext jargon on the happy path.

## Locked MVP (build this, nothing else)

### Mastermind
- 4 positions, 6 colors (or digits 1–6).
- Secret code: `FHE.rand*` or setter-sealed; **never** plaintext onchain.
- Guess → encrypted compare → return encrypted black/white counts → userDecrypt to solver only.
- Max 8–10 guesses. Clear or burn.
- **Power grant (encrypted):** e.g. `power += (maxGuesses - guessesUsed) * K` under FHE (capped). On fail, small consolaton or zero.

### Duel
- Two addresses with encrypted Power.
- Stake optional (ERC-7984 chips) into escrow.
- `FHE.gt` / tie handling with `FHE.rand` if equal.
- Public decrypt **winner bit only** (and maybe that a duel happened).
- Loser’s Power unchanged or slight encrypted decay — keep simple: winner takes stake only.

### Out of MVP
- Minesweeper dungeon, daily global puzzle, riddle vault, fog checkers, multi-relic draft (keep Cipherdraft as optional money demo later).
- Long spy campaign map / inventory RPG.

## Absolute perfection vs Dec 14

| Bar | Verdict |
| --- | --- |
| Absolute perfection of full spy franchise | **Fail** under the clock |
| Focused Cipherops (Mastermind + one duel) | **Pass path to top 3** if Sepolia E2E + human video land |
| Fun without leaving privacy core | **Pass** — the code and Power *are* the game |

## Build order (one project, two contracts or one facade)

1. ~~Local engine + spy UI mock (Mastermind)~~ **Done** — `/play/cipherops` + Three.js vault env.  

2. Secret Power Duel UI (Act 2).  
3. `CipheropsMastermind.sol` (code, guess, hint allow, power grant).  
4. `CipheropsDuel.sol` (gt + settle) **or** one contract with both modules.  
5. Sepolia + 3-min real-person pitch + X + form.

**Concurrent judge score (projected):** ahead of sealed draft on puzzle clarity + spy narrative; behind Kryphochroma on multiplayer card depth; **ahead** of fog checkers on schedule.
