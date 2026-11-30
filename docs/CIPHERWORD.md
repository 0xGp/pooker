# Cipherword — Encrypted Wordle Academy (Season 5)

**Status:** Flagship puzzle + Zama onboarding funnel.  
**Deadline:** 14 Dec 2026 AOE.  
**Play:** `/play/cipherword`

## Research debate — what should we build?

| Option | Fun | Confidentiality | Ecosystem growth | Judge risk |
| --- | --- | --- | --- | --- |
| A. Plain Wordle + FHE seal | High | Strong litmus | Weak (no learn path) | “Seen FHEordle before” |
| B. Quiz-only Zama flashcards | Low | Weak (not a real game) | Strong for builders | Fails “games people want to play” |
| C. **Wordle + FHE.allow hints + Easy→Advanced tracks** | High | Strong | Strong (docs + Hub) | **Best balance** |

**Locked choice: C.** Season 5 text is explicit: *“FHE working is the entry ticket, not the goal: we are looking for games that are fun.”* Education must ride inside entertainment, not replace it.

### Judge criteria (official Season 5)

Source: [Zama Developer Program Season 5](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)

| Criterion | How Cipherword Academy answers |
| --- | --- |
| Gameplay / UX | Familiar Wordle; tracks + one-tap `FHE.allow` hints make encrypted state feel simple |
| Confidentiality design | Answer sealed; explorer-public answer = no game. Hints grant **metadata**, not plaintext |
| Fairness | Word pick → `FHE.rand*` on Sepolia; scoring deterministic under FHE |
| Functionality | Small state (5 letters) → realistic Sepolia E2E |
| Demo quality | Guess → hint lesson → colors → win → open docs link in &lt;3 min |
| Code quality | Engine tests + curriculum module + contract stub |

### Litmus
**Pass.** Public answer kills Wordle. Public Hub copy does **not** kill the sealed round.

## Community / ecosystem thesis

Cipherword is a **playable on-ramp** into:

- [docs.zama.org/protocol](https://docs.zama.org/protocol) — types, ops, ACL, rand  
- [Developer Hub](https://www.zama.org/developer-hub) — Shield · Unshield · Send · Earn · Swap  
- [awesome-zama](https://github.com/zama-ai/awesome-zama) + [zama-ai](https://github.com/zama-ai)  
- ERC-7984 / cUSDT (Season 5 reward currency)

**Tracks map the real learning curve:**

| Track | Teaches | Hint budget |
| --- | --- | --- |
| Easy | Hub apps (shield/send/earn/swap metaphors) | 3 |
| Medium | `euint` / `ebool` / `FHE.eq` / `FHE.allow` / inputs | 2 |
| Hard | `rand`, bounds, `select`, handles, batching | 2 |
| Advanced | cUSDT, stake, wraps, mint, ACL compliance | 1 |

Hints mirror **ACL**: `allowHint()` spends a grant of knowledge. Harder tracks = fewer allows. Winning with unused hints boosts Power (duel hook).

### Why this grows the public (not only Solidity pros)

1. **Public** plays Wordle; leaves knowing Shield ≠ Unshield and why privacy matters.  
2. **Devs** climb Easy→Advanced and land in Protocol docs with a concrete mental model.  
3. **Forum / debate** fuel: FHEordle clones vs academy — we win by **onboarding + Sepolia + Power**, not novelty alone.

## How Zama FHE fits the game core

1. Seal word as five `euint8` (A=1…Z=26).  
2. Score green/yellow with `FHE.eq` / `FHE.select` (duplicate-safe).  
3. `FHE.allow` tile results **only to the solver**.  
4. Optional: encrypted Power → duel with `FHE.gt`.  
5. Optional: ERC-7984 stake on the daily sealed word.

**Commit-reveal alone** cannot give mid-game colors without leaking the word.

## Concurrent judge score (projected)

**Top-3 competitive** if Sepolia E2E + human 3-min pitch land.  
Academy angle differentiates vs Kryphochroma (multiplayer depth) and plain FHEordle (no curriculum). Risk: judges may discount “edu skin” unless the sealed Wordle loop is still the hero of the video — lead with fun, close with learn links.

## MVP now / next

- [x] Local Wordle + tracks + FHE.allow hints + curriculum from Protocol/Hub  
- [x] Engine tests  
- [x] Entertainment UI: intro how-to → round desk (stakes + rivals) → live play (SFX/music) → podium  
- [x] Practice-chip betting mock (doubles on win) — labeled not real money  
- [ ] Sepolia `Cipherword.sol` full yellow + win + ERC-7984 pot  
- [ ] Real multiplayer / social table (replace mock rivals)  
- [ ] Video + X + form by Dec 14 AOE  
