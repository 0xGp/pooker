# Season 5 Confidential Gaming — full scenario scorecard

**Source:** [Zama Season 5](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)  
**Deadline:** 14 Dec 2026 AOE  
**Core ask:** A game that **couldn’t exist** if state were fully public — and that people want to play. FHE is the entry ticket, not the product.

## Official bars (what judges score)

1. **Gameplay / UX** — fun, intuitive; encrypted state feels simple  
2. **Confidentiality design** — what stays encrypted, and does it matter? Litmus: public state kills the game  
3. **Fairness** — chance uses onchain randomness / verifiable outcome  
4. **Functionality** — full round E2E on **Sepolia**  
5. **Demo quality** — 3-min **real-person** video  
6. **Code quality** — clean, tested, documented  

Also required: contract + frontend, docs, X post. Rewards in **cUSDT (ERC-7984)**.

Scores below are **design fit / projected judge read** if Sepolia + video land.  
**Functionality today:** all lanes are mostly **local mock** → Sepolia column is the honest gap.

---

## Master table (0–10)

| Scenario | Gameplay | Confidentiality litmus | Fairness path | Sepolia realism | Demo clarity | Code path | **Total /60** | Verdict |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **Ciphercheck** (Hidden Checkers + Peek + chat) | 8 | **9** | 7 | 5 | **9** | 8 | **46** | **Submit this** |
| **Cipherops** (Mastermind + Power duel) | **9** | **9** | 8 | **8** | **9** | 8 | **51** | Top design; lighter Sepolia |
| **Cipherword** (sealed Wordle + hunt) | 7 | 8 | 8 | **8** | 7 | 8 | **46** | Strong but FHEordle-ish |
| **Cipherdraft** (sealed picks) | 7 | **9** | **9** | **9** | 8 | 8 | **50** | Best money/fairness story |
| **Cipherfleet** (Sudoku Battleship) | 8 | **9** | 8 | 5 | 8 | 7 | **45** | Pass litmus; heavy |
| **Cipherun** (privacy runner) | **9** | 7 | 6 | 6 | **9** | 7 | **44** | Fun; litmus softer |
| Classic public checkers | 8 | **1** | 5 | 9 | 8 | 8 | **39** | **Fail** — do not submit |

---

## Scenario-by-scenario (Zama guideline judgment)

### 1. Ciphercheck — Hidden Checkers (current home)

| Bar | Score | Why |
| --- | ---: | --- |
| Gameplay | 8 | Everyone knows checkers; Peek + chat add spice without a tutorial wall |
| Confidentiality | **9** | Far enemy army hidden; Peek = paid temporary allow; secret chat = recipient-only. **Litmus: explorer shows all pieces → fog dies** |
| Fairness | 7 | Moves deterministic; optional `FHE.rand` seat/open; Peek stake → ERC-7984 later |
| Functionality | 5 | Strong **mock**; vision + jump under FHE on Sepolia still open |
| Demo | **9** | Hide → get close → see → Peek glows → notify opponent — crystal in 3 min |
| Code | 8 | Engine + tests + plain UX |

**Guideline fit:** Passes “games that couldn’t exist before” **if** fog is real onchain, not only client filter.  
**Risk:** Judges may ask “is fog just a frontend?” → must ship sealed occupancy + `FHE.allow` vision.  
**Entertainment:** Yes (hide-and-seek checkers + pay to peek).  
**Guests:** Must stay fogged — if spectators see all, litmus fails.

### 2. Cipherops — Encrypted Mastermind + Power duel

| Bar | Score | Why |
| --- | ---: | --- |
| Gameplay | **9** | Instantly understood |
| Confidentiality | **9** | Code + Power stay sealed; hints only to solver |
| Fairness | 8 | Rand code; deterministic pegs; `FHE.gt` duel |
| Functionality | **8** | Tiny state → easiest Sepolia E2E |
| Demo | **9** | Guess → pegs → Power → duel |
| Code | 8 | Already scaffolded in repo |

**Guideline fit:** **Best pure FHE textbook** for Dec 14 schedule.  
**Risk:** Less “social multiplayer” than checkers unless duel is Act 2.

### 3. Cipherword — Sealed Wordle / academy

| Bar | Score | Why |
| --- | ---: | --- |
| Gameplay | 7 | Familiar but doc-hunt confused players; Wordle alone is fine |
| Confidentiality | 8 | Sealed answer = litmus pass |
| Fairness | 8 | `FHE.rand` word |
| Functionality | **8** | 5 letters = cheap Sepolia |
| Demo | 7 | Needs polish; education can distract from fun |
| Code | 8 | Engine + curriculum ready |

**Guideline fit:** Pass litmus; Season 5 text says **fun first** — academy is bonus, not the hero.  
**Risk:** “We’ve seen FHEordle.”

### 4. Cipherdraft — Sealed Relic Draft

| Bar | Score | Why |
| --- | ---: | --- |
| Gameplay | 7 | Draft/auction — clear if framed well |
| Confidentiality | **9** | Mid-round public picks kill the draft |
| Fairness | **9** | Blind priority + compare; ERC-7984 chips story |
| Functionality | **9** | Lightest onchain shape after Mastermind |
| Demo | 8 | Lock → reveal → score |
| Code | 8 | Designed |

**Guideline fit:** Excellent for **confidential money + fairness**. Slightly less “toy game” vibe than checkers/Mastermind.

### 5. Cipherfleet — Sudoku Battleship

| Bar | Score | Why |
| --- | ---: | --- |
| Gameplay | 8 | Strong genre mash |
| Confidentiality | **9** | Hidden fleet/digits |
| Fairness | 8 | Shot results under FHE |
| Functionality | 5 | Board weight = Sepolia risk for Dec 14 |
| Demo | 8 | If scoped tight |
| Code | 7 | Heavier |

**Guideline fit:** Litmus **pass**; schedule risk **high**.

### 6. Cipherun — Privacy runner

| Bar | Score | Why |
| --- | ---: | --- |
| Gameplay | **9** | Instant fun |
| Confidentiality | 7 | Cloak-as-dodge is clever; some judges may say “could be a client power-up” |
| Fairness | 6 | Weak chance story unless cloak/lane sealed onchain |
| Functionality | 6 | Need real sealed state to defend litmus |
| Demo | **9** | Best “feel” video |
| Code | 7 | Built |

**Guideline fit:** Fun entry; **harder to prove** “couldn’t exist without FHE” than fog army or sealed code.

### 7. Classic public checkers

**Fail.** Explorer shows everything → confidentiality does not shape play.

---

## Litmus one-liners (use in video)

| Game | Line |
| --- | --- |
| Ciphercheck | If the explorer showed every enemy piece, Hidden Checkers would not exist. |
| Cipherops | If the vault code were public, there would be no puzzle. |
| Cipherword | If the answer were public, Wordle would be over before guess one. |
| Cipherdraft | If picks were public mid-round, the second player always copies. |
| Cipherfleet | If the fleet were public, Battleship would be empty clicking. |
| Cipherun | If your lane were always public, every scanner would hit. |

---

## Concurrent recommendation (Dec 14)

1. **Ship one game E2E on Sepolia** — not six mocks.  
2. **Best schedule pick:** **Cipherops** (smallest FHE surface) **or Ciphercheck** (current UX + Peek money story) — pick one and finish.  
3. **Best money/fairness pick:** Cipherdraft (+ ERC-7984 chips).  
4. **Do not submit** classic public checkers or Caesar-only flavor.  
5. Video: real person, ≤3 min, say the litmus line, show one full round.

### If you stay on Hidden Checkers
Must-have for judges:  
encrypted enemy cells · allow vision on contact · Peek = last-move trail (yellow) paid in Sepolia / coins · guests don’t get full board · human demo of fog → yellow Peek glow → capture.
