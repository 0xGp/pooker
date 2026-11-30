# Cipherdraft — Sealed Relic Draft (Season 5)

**Status:** sealed-draft flagship lane (alongside Cipherfleet).  
**Deadline:** 14 Dec 2026 AOE.

## Why this wins

| Bar | Verdict |
| --- | --- |
| Incomplete information | **Pass.** Picks stay sealed until both lock. If public mid-round, second player always mirrors. |
| Commit-reveal insufficient | **Pass path.** Priority bids + multi-round pool need blind compare (`eq`/`lt`/`select`), not just hash reveal. |
| Season 5 litmus | **Pass.** Explorer-visible picks kill the draft. |
| Demo in 3 minutes | **Pass.** Lock → reveal → score. Four rounds. |
| vs Kryphochroma | Different genre: **auction/draft**, not hidden-hand shedding. |

## Rules (MVP)

- Public pool of **8 Relics** (name + power visible).
- **2 players**, **4 rounds**.
- Each round: both submit a **sealed pick** (pool index) + **sealed priority** (1–99) for collisions.
- After both lock: reveal outcomes only.
  - Different picks → both take their Relic.
  - Same pick → higher priority wins it; loser gets nothing that round.
- Score = sum of Relic powers. Highest score wins (tie = draw).

## How Zama FHE is used

1. `euint8 pick` + `euint8 priority` via `FHE.fromExternal`.
2. Collision: `FHE.eq(p1Pick, p2Pick)`.
3. Winner on collide: `FHE.gt` / `FHE.select` on priorities.
4. Public decrypt only **assignment codes** (who got which Relic), after both lock.
5. **Randomness** + **private money** — see below (Season 5 fairness + stake story).

## Randomness (`FHE.rand*`) — where it belongs

Sealed draft is mostly **choice**, not dice. Randomness is the **fairness layer** for ties and optional pack noise — not a slot machine bolted on.

| Moment | What stays secret | FHE op | Why judges care |
| --- | --- | --- | --- |
| Exact priority tie (both pick same Relic, same priority) | Tie-break bit until resolve | `FHE.randEuint8` (or bit) → `FHE.select(winner…)` | Onchain verifiable chance; no house re-roll |
| Optional: shuffle which 8 Relics appear in the pool | Deck order | `FHE.rand*` per slot, then public-decrypt catalog once locked | Fair deal; explorer can’t snipe the pool early |
| Optional: blind “wild” Relic power | Power until end | `FHE.randEuint8` bounded + add into encrypted score | Extra incomplete info |

**MVP schedule (recommended):** only use rand for **priority-tie break**. Pool stays public (names/powers visible) so the demo stays clear in 3 minutes.

Flow on collide + equal priority:

1. Both already locked encrypted pick + priority.  
2. Contract computes `samePick` and `prioTie` under FHE.  
3. `r = FHE.randEuint8(…)` inside the resolve tx (not `eth_call`).  
4. `FHE.select` awards the Relic to P1 or P2 from `r`.  
5. Public-decrypt **assignment only** — not future rounds’ picks.

Do **not** use client `Math.random` for settlement. Mock can fake it; Sepolia must use `FHE.rand*`.

## Private money / betting (ERC-7984)

Season 5 rewards are in **cUSDT (ERC-7984)**. Your game should show the same privacy story for stakes:

| Step | What happens | Privacy |
| --- | --- | --- |
| 1. Stake in | Each player `setOperator(draft, deadline)` then `confidentialTransferFrom` entry fee (`euint64`) into the match escrow | Balance + bet size stay encrypted |
| 2. Play | Sealed picks / resolve as above | Picks encrypted |
| 3. Settle | Winner (or draw split) gets escrow via confidential transfer | Payout amount encrypted; only winner decrypts their balance |
| 4. Optional | Public-decrypt a **win flag** only (who won), not bet sizes | Spectators see outcome, not bankrolls |

**Demo-friendly variant (like Cipher21 chips):** deploy a small ERC-7984 “Draft Chips” with a faucet `claim()` so judges don’t need mainnet cUSDT. Same operator + confidential transfer pattern.

**Litmus for money:** if explorer showed every bet and balance, private staking dies. Combined with sealed picks, you hit both Season 5 pillars: **confidentiality** + **verifiable fairness** (rand on ties).

## End-to-end round (Sepolia story)

```
join → confidential stake in
  → lock(encryptedPick, encryptedPriority) ×2
  → resolve: eq / gt / (rand if tie) / select
  → publicDecrypt assignment codes
  → after 4 rounds: confidential payout to winner
```

## Mock vs Sepolia

- **Mock (now):** local engine + CPU; priority tie uses salt parity (stand-in for `FHE.rand`).
- **Sepolia:** Hardhat FHEVM template + `Cipherdraft.sol` + ERC-7984 chip/cUSDTMock stake.
