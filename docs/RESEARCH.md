# Seedrush: Research and Decisions (Phase 1)

Status: Phase 1 complete. The escrow-tournament design below (Merkle payouts, top 15%, Postgres) was later replaced by daily per-game vaults with a top-three split; see `OPEN_QUESTIONS.md` section A0 and `ARCHITECTURE.md`.
Research date: 2026-10-18. All version numbers below were read from the npm registry or official release pages on that date, not recalled from memory.

> Testnet prototype. Not audited. Not for real funds.

---

## 0. Summary of decisions

| Area | Decision |
| --- | --- |
| Chain | Base Sepolia (chain ID `84532`) plus local Anvil (`31337`). No mainnet. |
| Payouts | Merkle root of `(tournamentId, account, amount)` leaves, posted by an operator key, with a challenge delay during which a separate owner key can revoke the root. Winners pull their ETH. |
| Contract base | Solidity `0.8.37` (pinned, not floating), OpenZeppelin Contracts `5.6.1`: `Ownable2Step`, `ReentrancyGuard`, `Pausable`, `MerkleProof`. |
| Off-chain tree | `@openzeppelin/merkle-tree` `1.0.8`, `StandardMerkleTree` with encoding `["uint256","address","uint256"]`. |
| PRNG | sfc32 (128-bit state), seeded from a 256-bit server seed, integer outputs only. |
| Simulation | 60 ticks per second fixed timestep, integer-only game state, render decoupled. |
| Anti-cheat | Server-issued seed after on-chain entry, streamed input log, headless server replay, wall-clock submission window, bot heuristics. |
| Frontend | Next.js `16.4.x` App Router, React `19.x`, wagmi `2.19.x` + viem `2.x` + RainbowKit `2.2.x`, SIWE via `viem/siwe`. |
| Backend | Next.js 16 route handlers in `apps/web` (Node.js runtime). Free-play scores in SQLite. Tournament tables still planned on Postgres via Drizzle. Revised 2026-10-18: no separate Fastify app. |
| Contracts tooling | Foundry (forge, anvil), Slither via `uv tool install slither-analyzer`. |
| TypeScript | `6.0.x` (not 7.x, see section 3.5). |
| Monorepo | pnpm workspaces (pnpm `10.33.0` installed locally). |

---

## 1. Smart contract patterns

### 1.1 Escrow tournament pattern

Each tournament is a self-contained escrow bucket inside one `TournamentEscrow` contract. Lifecycle:

```
Created --(enter during [startTime, endTime))--> Open
Open --(after endTime, entries < minEntries)--> Cancelled  (anyone can trigger)
Open --(after endTime + RESULTS_DEADLINE, no results)--> Cancelled  (anyone can trigger)
Open --(after endTime, operator submitResults)--> ResultsPending
ResultsPending --(owner revokeResults during challenge delay)--> Open (operator may resubmit)
ResultsPending --(block.timestamp >= claimsOpenAt)--> Claimable
Claimable --(after claimDeadline, owner sweepUnclaimed)--> Closed
Cancelled --(each entrant calls refund)--> refunded
```

Decisions:

- **Entry window** is `[startTime, endTime)`. Play happens in the same window. The backend refuses to issue a play ticket if fewer than one full run (2 minutes plus grace) remains before `endTime`, and the UI warns before the entry transaction.
- **One entry per address per tournament.** Simple, auditable, and removes multi-entry pool-share games. Sybil wallets are still possible (see risks).
- **Minimum entries** with permissionless cancel after `endTime`. This is the refund path required by the spec.
- **Results deadline (liveness guarantee):** if the operator never posts results within `RESULTS_DEADLINE` (proposed 7 days) after `endTime`, anyone can cancel and everyone is refunded. Without this, an absent or compromised operator could freeze the pool forever.
- **Owner emergency cancel** is allowed only before claims open. Cancelling never sends funds anywhere except back to entrants via pull refunds.
- **Max entries** (`0` = unlimited) is needed so head-to-head duels are capped at 2. This is an addition to the spec's `createTournament` signature (flagged in `OPEN_QUESTIONS.md`).

### 1.2 Payout distribution: options compared

| Option | How it works | Pros | Cons | Verdict |
| --- | --- | --- | --- | --- |
| (a) Merkle root | Backend posts one root per tournament; each winner submits a proof of `(tournamentId, account, amount)`. | One cheap tx per tournament for the operator; O(log n) claim; root is public and auditable; whole payout table is published and anyone can recompute it from published scores; a challenge window is natural. | Root can encode a wrong payout table if the operator key is compromised (mitigated below); proofs must be served off-chain. | **Chosen.** |
| (b) EIP-712 signed claims | Backend signs a voucher per winner. | No root posting tx; flexible. | No single public commitment for the whole table, so nobody can audit total payouts before money moves; a compromised signer key can mint vouchers instantly (no challenge window unless added per voucher); must track nonces. | Rejected. |
| (c) On-chain loop | Contract iterates winners and pushes ETH. | Simple to read. | Gas grows with winners; one reverting recipient blocks everyone (SWC-113 / SWC-128, DoS with failed call and block gas limit). | Rejected. |

**Damage limits on a bad root** (defence in depth, all enforced on-chain):

1. `totalPayout + fee == pool` at submission (stricter than the spec's `<=`; see 1.6). An operator cannot move more than the pool.
2. `claimedTotal[t] + amount <= totalPayout[t]` on every claim. Even a malicious root cannot drain other tournaments' money.
3. **Challenge delay** (proposed 1 hour on testnet, bounded by contract constants such as `[10 minutes, 7 days]`) between `submitResults` and `claimsOpenAt`. During the delay, the **owner** (a different key from the operator) can `revokeResults`. Off-chain, the full leaf list and all verified replays are published so anyone can recompute the root and raise a dispute.
4. **Key separation:** operator key is a hot key in the backend env (testnet only); owner key should be a hardware wallet or Safe. The operator cannot withdraw fees, change the operator, unpause, or sweep.

### 1.3 Pull over push

All ETH leaves the contract only through functions called by the recipient: `claim`, `refund`, `withdrawFees` (owner, to a chosen address). This follows the Consensys "Favor pull over push for external calls" recommendation and isolates each external call in its own transaction. A contract that rejects ETH can only hurt itself.

Source: Consensys Diligence, External Calls: https://consensysdiligence.github.io/smart-contract-best-practices/development-recommendations/general/external-calls/

### 1.4 OpenZeppelin building blocks (verified)

Version: `@openzeppelin/contracts` **5.6.1** (npm `latest`; `5.7.0` is tagged `dev`, so not used). Paths verified by extracting the published 5.6.1 tarball:

```solidity
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
```

Notes:

- In v5, `Pausable` and `ReentrancyGuard` live in `utils/` (not `security/` as in v4). Confirmed in the tarball.
- `MerkleProof` exposes `verify(bytes32[] memory, bytes32, bytes32)` and `verifyCalldata(bytes32[] calldata, bytes32, bytes32)`. We use `verifyCalldata` in `claim` (cheaper; proofs arrive as calldata).
- `ReentrancyGuardTransient` exists (needs `pragma ^0.8.24` and EIP-1153 transient storage). We use the classic `ReentrancyGuard` to avoid depending on the target EVM version (see 1.9).
- `Ownable2Step` over `AccessControl`: we have exactly two privileged roles (owner, operator). `Ownable2Step` gives safe two-step ownership transfer; the operator is a single address settable by the owner. `AccessControl` would add role-admin complexity with no benefit here.
- Install in Foundry by pinning the git tag: `forge install OpenZeppelin/openzeppelin-contracts@v5.6.1` with remapping `@openzeppelin/contracts/=lib/openzeppelin-contracts/contracts/`.

### 1.5 Merkle leaf encoding (off-chain vs on-chain)

From the `@openzeppelin/merkle-tree` README (fetched 2026-10-18), `StandardMerkleTree` leaves are double-hashed:

```solidity
bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(addr, amount))));
```

The double hash prevents a 64-byte leaf being reinterpreted as an internal node (second-preimage attack). Internal pairs are sorted-hashed, matching `MerkleProof.verify`.

Our encoding:

```ts
// off-chain (packages/shared)
StandardMerkleTree.of(values, ["uint256", "address", "uint256"]); // [tournamentId, account, amountWei]
```

```solidity
// on-chain (claim)
bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(tournamentId, msg.sender, amount))));
```

Rules:

- **One leaf per account per tournament.** The payout builder aggregates before building the tree. This makes the `claimed[tournamentId][account]` flag sufficient against double claims.
- Amounts are serialized as decimal strings (wei) in JSON, never JS numbers.
- Acceptance test (Phase 3/4): generate a tree in TypeScript, export proofs to a JSON fixture, and verify them in a Foundry test with `vm.readFile` + `vm.parseJson`. The same fixture is checked in a Vitest test with `StandardMerkleTree.verify`.

Library version: `@openzeppelin/merkle-tree` **1.0.8**. Note: the README links to Contracts 4.x docs, but the leaf format and `MerkleProof` semantics are unchanged in 5.x (verified: 5.6.1 `MerkleProof.verify` still uses sorted-pair commutative hashing via `Hashes.commutativeKeccak256`; the tarball contains `utils/cryptography/Hashes.sol`).

### 1.6 Fee and rounding

- `feeBps` per tournament, bounded by `MAX_FEE_BPS = 1000` (10%), a contract constant. The product default is 700 (7%).
- Fee is computed on-chain at submission: `fee = pool * feeBps / 10_000` (floor). Fixed at creation, so the operator cannot change it later.
- **Rounding remainder goes to 1st place.** The off-chain payout builder computes each prize with floor division, then adds the remainder to rank 1 so that `sum(prizes) == pool - fee` exactly. The contract enforces equality (`totalPayout == pool - fee`), which is stricter than the spec's `totalPayout + fee <= pool` and removes any "dust" that would need an owner.
- **Ties:** tied players share the combined prizes of the positions they occupy equally; the indivisible remainder goes to the tied player whose verified run was submitted first.

### 1.7 Unclaimed funds

After `claimDeadline = claimsOpenAt + CLAIM_PERIOD` (proposed 90 days), the owner may call `sweepUnclaimed(tournamentId)`, which moves `totalPayout - claimedTotal` into the platform fee balance. Refunds for cancelled tournaments **never expire** (they are the players' own money, never earned by the platform). This is a product/legal decision and is listed in `OPEN_QUESTIONS.md`.

### 1.8 Pitfall checklist (to be tested in Phase 3)

| Pitfall | Reference | Mitigation |
| --- | --- | --- |
| Reentrancy on claim/refund | SWC-107 | Checks-effects-interactions (mark `claimed`/`refunded` before the call) plus `nonReentrant`; malicious re-entering receiver test. |
| `transfer`/`send` 2300-gas stipend | Consensys external calls; Solidity 0.8.31 deprecates `send`/`transfer` | `(bool ok, ) = to.call{value: amount}("")`, revert with a custom error on failure. |
| Unchecked call return | SWC-104 | Always check `ok`. |
| Griefing by ETH-rejecting contracts | SWC-113 | Pull payments; only the rejecting account's own tx fails; test with a reverting receiver. |
| Unbounded loops / gas DoS | SWC-128 | No loops over entrants or winners anywhere on-chain. |
| Integer rounding | SWC-101 class | Fee floor; exact-sum enforcement; fuzz tests on fee/payout math. |
| Double claim | SWC-121 analogue | `claimed[t][account]`; one leaf per account; tournamentId inside the leaf. |
| Operator key compromise | n/a | Challenge delay plus owner revoke, per-tournament payout cap, key separation. |
| Front-running entry | SWC-114 | Fixed price, one entry per address, no ordering advantage. Results submission is operator-only, so front-running it gains nothing. |
| Forced ETH (selfdestruct / coinbase) | SWC-132 | Never use `address(this).balance` in accounting; track liabilities in storage. Invariant is `balance >= liabilities`, not `==`. |
| Timestamp reliance | SWC-116 | Windows measured in minutes/hours/days; seconds-level skew is irrelevant. |
| Floating pragma / old compiler | SWC-103 / SWC-102 | `pragma solidity 0.8.37;` exactly. |
| `tx.origin` auth | SWC-115 | Not used. |

**Security references.** The SWC registry homepage itself states it "has not been thoroughly updated since 2020" and points to the **EEA EthTrust Security Levels** and **SCSVS** for maintained guidance. We use SWC IDs only as familiar labels and treat EthTrust/SCSVS and the Consensys field guide as primary:

- SWC registry (unmaintained notice): https://swcregistry.io/
- Consensys smart contract best practices: https://consensysdiligence.github.io/smart-contract-best-practices/
- OpenZeppelin merkle-tree: https://github.com/OpenZeppelin/merkle-tree
- Foundry invariant testing: https://getfoundry.sh/forge/invariant-testing
- Slither: https://github.com/crytic/slither

### 1.9 Compiler and EVM version

- Latest stable Solidity is **0.8.37** (released 2026-09-10, per https://github.com/ethereum/solidity/releases, now `argotorg/solidity`). It includes two "important" security bugfixes over 0.8.36, so we pin 0.8.37.
- Since 0.8.31 the default EVM target is `osaka`. Base's support for every Osaka opcode is **not verified** here, so `foundry.toml` will set `evm_version = "cancun"` explicitly (Cancun has been live on Base since the Ecotone upgrade). Listed in `OPEN_QUESTIONS.md`.

### 1.10 Testing strategy (Foundry)

- Unit tests for every function and revert path.
- Fuzz tests: fee math (`pool`, `feeBps`), payout-sum equality, entry counts.
- **Invariant tests** with a handler contract and ghost variables (pattern from Foundry docs):
  - `address(escrow).balance >= escrow.totalLiabilities()`, where liabilities are open pools plus unrefunded entries plus unclaimed prizes plus unwithdrawn fees.
  - No address claims twice (ghost map).
  - No claim succeeds before `claimsOpenAt` (handler asserts).
  - Total paid per tournament `<= pool`.
  - Use `max_time_delay` (Foundry v1.7+ feature) so the fuzzer moves time between calls; this matters for deadlines and delays.
- Attack tests: re-entering receiver on `claim` and `refund`; receiver that always reverts.
- `forge test --gas-report` for the gas report.
- Slither: `uv tool install slither-analyzer` (recommended by the Slither README; requires Python 3.10+, local Python is 3.12.15). Findings are triaged in `docs/SECURITY.md` in Phase 3.

### 1.11 Chain choice (verified from docs.base.org)

| Item | Value | Source |
| --- | --- | --- |
| Chain ID | `84532` | https://docs.base.org/base-chain/quickstart/connecting-to-base |
| Public RPC | `https://sepolia.base.org` (rate limited; use a provider in practice) | same |
| Tx submission endpoint | `https://sepolia-sequencer.base.org` | same |
| Explorer | `sepolia.basescan.org` | same |
| Faucet | Docs say "Base faucets" and the Circle faucet for USDC; exact faucet URL not pinned | https://docs.base.org/base-chain/tools/network-faucets |

**Time-sensitive finding:** the Base **Denim** upgrade activates on Base Sepolia on **2026-10-21 18:00 UTC** (three days after this research). It replaces 2-second blocks plus Flashblocks with native 200ms canonical blocks; `block.timestamp` stays seconds-based. Impact on us:

- Do not depend on Flashblocks APIs.
- Expect five blocks per second: event polling must paginate `eth_getLogs` by block range and store a cursor.
- Several blocks can share the same `block.timestamp`. Our logic only compares timestamps against windows, so this is fine.

Sources: https://docs.base.org/upgrades/denim/overview, https://docs.base.org/upgrades/overview

Transaction ordering on Base is by priority fee and arrival time (https://docs.base.org/specifications/transactions/transaction-ordering). Our contract gives no advantage to ordering, so this does not create a front-running vector.

---

## 2. Deterministic game engine and anti-cheat

### 2.1 Seeded PRNG: sfc32

Compared (source: bryc's JS PRNG survey, https://github.com/bryc/code/blob/master/jshash/PRNGs.md):

- **mulberry32**: tiny 32-bit state. The survey notes that, per a later comment by its author, it "appears to skip a third of all 32-bit values", and the author recommends SplitMix32 instead. Rejected for anything competitive.
- **sfc32** (Small Fast Counter, from PractRand): 128-bit state, passes PractRand and TestU01 BigCrush, very fast, pure 32-bit integer ops (`|0`, `>>>`, `+`, `^`, `<<`). **Chosen.**

Implementation rules:

- State is four `uint32` words taken from the 256-bit tournament seed (first 16 bytes). We then discard the first 15 outputs to mix the state.
- The engine API exposes **integers only**: `nextU32()` and `nextInt(n)` using rejection sampling (no modulo bias). The float form `(t >>> 0) / 4294967296` is never used in game logic.
- Each game stream is derived independently (for example a separate PRNG for Tetris pieces and for any garbage/events) so that adding a feature never shifts another stream.

### 2.2 Fixed-timestep simulation

Following Glenn Fiedler's "Fix Your Timestep!" (https://gafferongames.com/post/fix_your_timestep/): the renderer produces time and the simulation consumes it in fixed `dt` steps via an accumulator, with a clamp to avoid the "spiral of death". Interpolation is cosmetic only.

- Simulation: **60 ticks per second**. Tetris run = exactly **7200 ticks** (2 minutes).
- The engine is a pure function `step(state, inputsForTick) -> state`. It never reads clocks. Wall clock is used only by the client loop to decide how many ticks to run, and by the server to enforce the submission window.

### 2.3 Input recording and replay verification

Pattern: "deterministic lockstep" (https://gafferongames.com/post/deterministic_lockstep/): send inputs, not state; the same initial state plus the same inputs must give a bit-identical result.

- Input log entries are key **transitions** `{t: tick, k: key, d: down|up}`. Auto-shift (DAS/ARR) is computed inside the engine from held state, so the log stays small and holds real human timing.
- The client hashes the final state (FNV-1a over a canonical serialization) and submits `{ticketId, log, claimedScore, finalHash}`.
- The server re-runs the engine headlessly with the server-held seed and rejects on any mismatch of score or hash, or on a malformed log: non-monotonic ticks, tick `>= runTicks`, unknown key, too many events, or over the byte cap.
- **Streaming:** the client sends input chunks every ~2 seconds during play. The server rejects runs whose chunks arrive faster than real time allows. This blocks "tool-assisted" runs (slow motion, rewind, offline search), because replay verification alone proves only that the score matches the inputs, not that a human produced them in real time.

### 2.4 Floating-point determinism

ECMA-262 specifies `+ - * /` on Numbers as IEEE-754 double operations, but its note on Math functions says the behaviour of `acos, …, cos, exp, …, pow, random, sin, …, tan, tanh` "is not precisely specified" and "some latitude is allowed in the choice of approximation algorithms" (https://tc39.es/ecma262/#sec-function-properties-of-the-math-object). So these functions can differ between V8 (Node, Chrome), SpiderMonkey and JavaScriptCore.

Decision: **integer-only game state.**

- Tetris is naturally integer.
- Pong/pinball use integer sub-pixel coordinates (1 px = 256 units), integer velocities, and a precomputed table of integer velocity vectors per bounce-angle bucket, committed as literals. No trig, `pow`, or `sqrt` at runtime.
- All values are kept below 2^31 so `|0` and `Math.imul` semantics are exact.
- An ESLint `no-restricted-properties` / `no-restricted-globals` rule bans `Math.random`, `Date`, `performance`, and the imprecise Math functions inside `packages/engine`.
- Cross-runtime test: the same seed and inputs are replayed in Node (Vitest) and in Chromium (Playwright) and must produce identical score and state hash.

### 2.5 Tetris subset

From the TetrisWiki guideline pages (https://tetris.wiki/Scoring, https://tetris.wiki/Super_Rotation_System, https://tetris.wiki/Random_Generator):

Included:

- 10x20 visible field (plus 2 hidden rows), 7 tetrominoes.
- **7-bag randomizer** (shuffle all seven, deal, repeat) with a seeded Fisher-Yates shuffle. Caps droughts (at most 12 pieces between I pieces).
- **SRS rotation with the standard guideline wall-kick tables** (J/L/S/T/Z shared table, separate I table, O does not kick). Not the Arika variant.
- **Hold** (once per piece), **5-piece next queue**, **ghost piece**, hard drop, soft drop.
- **Scoring (guideline):** Single 100, Double 300, Triple 500, Tetris 800 (× level); soft drop 1 per cell, hard drop 2 per cell; Back-to-Back Tetris ×1.5 (integer: `×3 / 2`); combo `50 × combo × level`.
- Level up every 10 lines; gravity from a fixed integer table (frames per row).
- **Lock delay** 30 ticks with a move-reset cap of 15.
- Fixed 7200-tick run; top-out ends the run early with the score so far.

Excluded from v1 (complexity and rules disputes): T-Spin detection, perfect-clear bonus. They can be added later behind a versioned ruleset ID.

**Ruleset versioning:** every replay records `engineVersion` and `rulesetId`. A tournament is pinned to one version, so engine updates never change past results.

### 2.6 Sudoku (free-play only)

- Generation: seeded randomized backtracking fills a full grid, then clues are removed in seeded order while a solver confirms a **unique solution** (the counter stops at 2 solutions).
- The minimum clue count for a uniquely solvable puzzle is 17 (McGuire, Tugemann, Civario, "There is no 16-Clue Sudoku", https://arxiv.org/abs/1201.0749). Our generator targets 24-40 clues.
- Difficulty: rate by the solving techniques needed (naked/hidden singles only = easy; needs pairs/pointing = medium; needs guessing = rejected for v1) plus clue count.
- **Bot problem:** any solver finishes in milliseconds, so the only signal is time, which a bot can fake by waiting. Mitigations to research further before paid mode: server-issued puzzle only at session start; live-timed sessions; minimum plausible human time per cell; per-cell entry-timing analysis; head-to-head duels. **Recommendation: Sudoku ships free-play only.** Paid Sudoku stays disabled until mitigations are measured.

### 2.7 Pong / pinball

- Pong vs a deterministic AI paddle (AI reacts with a fixed delay and a seeded error offset), integer physics as in 2.4. Score = points won in a fixed 2-minute run, tiebreak longest rally.
- Pinball is deferred: flipper/ball collision without trig or float physics is much more work. Proposed scope for Phase 5 is **Pong first**, with pinball optional.

### 2.8 Bot detection heuristics (flag, never auto-pay a flagged run)

- **Input timing:** coefficient of variation of inter-input intervals; humans show jitter, bots often show near-constant intervals or exact tick multiples.
- **Reaction time:** ticks from a new piece spawning to its first input; sustained < ~100ms (6 ticks) is suspicious.
- **APM / PPS:** pieces-per-second above top-human levels for the whole run.
- **Finesse perfection:** a run with zero wasted inputs over thousands of moves.
- **Streaming anomalies:** chunks arriving in bursts, gaps, or faster than real time.
- **Cross-account similarity:** near-identical logs across wallets (shared bot).

Flagged runs are held for manual review before inclusion in the payout tree. Thresholds are calibrated on real free-play data in Phase 6; until then they only log.

**Residual risk:** a real-time Tetris AI running in the browser can produce human-like inputs. Replay verification cannot detect this. This is the main fairness risk for paid Tetris and is why stakes must stay tiny on testnet and why `LEGAL_NOTES.md` treats real-money launch as out of scope.

---

## 3. Web3 frontend and backend

### 3.1 Wallet stack

npm registry, 2026-10-18:

| Package | Latest | Note |
| --- | --- | --- |
| `wagmi` | 3.7.7 | Latest major is 3. |
| `@rainbow-me/rainbowkit` | 2.2.11 | **peerDependency `wagmi: ^2.9.0`**, so it does not support wagmi 3 yet. |
| `wagmi@2` | 2.19.5 | Latest 2.x. |
| `viem` | 2.57.7 | |
| `@tanstack/react-query` | 5.104.4 | |
| `next` | 16.4.2 | Turbopack is the default bundler in 16; RainbowKit docs say it works with Turbopack. |
| `react` | 19.3.1 | |

**Decision: wagmi 2.19.x + RainbowKit 2.2.x + viem 2.x.** RainbowKit gives the 2000s-skinnable connect modal for free, and its installation docs (https://rainbowkit.com/docs/installation) cover the Next.js setup (`getDefaultConfig({ ssr: true, ... })`, `WagmiProvider` > `QueryClientProvider` > `RainbowKitProvider`). Moving to wagmi 3 means dropping RainbowKit or waiting for its wagmi-3 release; revisit in Phase 6.

RainbowKit requires a **WalletConnect project ID** (free, from WalletConnect/Reown Cloud). The user must create one (listed in `OPEN_QUESTIONS.md`). Injected wallets (MetaMask, Coinbase Wallet extension) work without it during development.

### 3.2 Sign-In with Ethereum (EIP-4361)

Spec: https://eips.ethereum.org/EIPS/eip-4361. Key requirements we implement:

- Nonce: at least 8 alphanumeric characters, chosen by the relying party per session initiation "with enough entropy to prevent replay attacks".
- The server must parse the message and check it against expected values (`domain`, `uri`, `chainId`, `nonce`, `expiration-time`) in addition to checking the signature.

**Library decision: `viem/siwe`** (`createSiweMessage`, `generateSiweNonce`, `parseSiweMessage`, and `publicClient.verifySiweMessage`, per https://viem.sh/docs/siwe/actions/verifySiweMessage), not the `siwe` npm package (3.0.0, which requires `ethers` as a peer dependency). `verifySiweMessage` also handles smart-contract-account signatures (ERC-1271/6492) through the public client.

Flow:

1. `GET /auth/nonce` → server stores `{nonce, expiresAt: +5 min, used: false}`.
2. Client builds the message with `createSiweMessage` (domain, uri, chainId `84532`, nonce, `expirationTime` +10 min) and asks the wallet to sign.
3. `POST /auth/verify {message, signature}` → server checks `domain`, `nonce` (exists, unused, unexpired), `chainId`, and the signature via `verifySiweMessage`, then marks the nonce used (single-use), creates a DB session, and sets an `httpOnly`, `SameSite=Lax`, `Secure` (in production) cookie.
4. `POST /auth/logout` deletes the session.

### 3.3 Reading chain events

- **Gating is done by state, not events:** before issuing a ticket the API calls `readContract(hasEntered(tournamentId, wallet))` on its own RPC. Events can be delayed or reorged; state at `latest` after the player's receipt is the source of truth.
- **Indexer:** a polling worker uses `getLogs` / `getContractEvents` over bounded block ranges with a persisted cursor (resumable, reorg-tolerant by re-reading the last N blocks). Preferred over `watchContractEvent`, which can miss events across restarts. Important with 200ms blocks after Denim.
- Finality: on testnet we accept `latest` after a receipt. A real launch would need to decide between `safe` (L1 batch posted, minutes) and `latest`.

### 3.4 Backend framework and database

Revised 2026-10-18 by the project owner: the HTTP API is Next.js route handlers in `apps/web`, on the Node.js runtime, not a separate Fastify process. Replay verification runs in those handlers. Route handlers set `runtime = "nodejs"` so they never run on the edge runtime. The indexer and finalizer remain a separate worker because they are timers, not requests.

The earlier Fastify note is kept as the option that was studied and then dropped:

- **Fastify 5.12.x** was the Phase 1 proposal: schema-first, with `@fastify/rate-limit` 11.x and `@fastify/cookie` 11.x. It is not part of the build.
- **Postgres + Drizzle ORM 0.45.x / drizzle-kit 0.31.x** remains the plan for tournament tables (sessions, tickets, payouts): SQL-first, typed, no separate engine binary. Prisma's current major is 7.x with 8.0 in RC, so it is in a migration period. Postgres is installed locally (`psql`/`postgres` found); Docker is also available.
- **Free-play scores** use Node's built-in `node:sqlite` (`DatabaseSync`) in `apps/web/data/`. That keeps `pnpm dev` free of a database service. Paid-play tables do not go in this file.
- **Request checks** are plain TypeScript with a hard byte cap before `JSON.parse`. zod 4.x remains available when the tournament routes are added.

### 3.5 Tooling versions

- **TypeScript 6.0.x**, not the 7.x line (7.0.2 is npm `latest`). `typescript-eslint` 8.71.2 declares `typescript >=4.8.4 <6.1.0`, so TS 7 would break linting. wagmi 2 needs TS `>=5.0.4`.
- **Vitest 5.x** for engine and API tests.
- **Foundry:** official install is `curl -L https://getfoundry.sh/install | bash` then `foundryup` (https://getfoundry.sh/introduction/installation). Docs reference v1.7.0 features. Foundry no longer ships npm packages. **Not installed on this machine yet.** It will be installed at the start of Phase 3 and the exact version pinned in CI.
- **Slither:** not installed; `uv` is not installed either. Install `uv` then `uv tool install slither-analyzer`, or use `brew install slither-analyzer` (Homebrew is present).

---

## 4. Seed derivation and commitment

- `seed = HMAC-SHA256(SEED_SECRET, "skill-arena:v1" || chainId || escrowAddress || tournamentId)` (32 bytes). Domain-separated per chain and contract so testnet and local seeds never collide.
- **Commitment:** `seedCommit = keccak256(seed)` is published when the tournament is created, so the operator cannot choose a favourable seed after seeing who entered. Proposed: an extra `seedCommit` argument stored on-chain in `createTournament` (flagged in `OPEN_QUESTIONS.md`); fallback is publishing it in the API and in the tournament's metadata.
- **Reveal:** after the tournament closes, the seed and every verified input log are published. Anyone can re-run the open-source engine to check every score, and with it the Merkle root.
- Known limitation: one tournament has one seed shared by all players, which fairness requires. A player who has started can leak the seed, so someone who has not entered yet could practice it. Mitigations: short tournaments, one run per entry, a ticket that must be started within minutes of issue, and duels with simultaneous start. Documented as a residual risk.

---

## 5. Economics defaults (all configurable in `packages/shared`)

- Fee: 7% default, contract max 10%.
- Paid places: `ceil(entries × 15%)`, minimum 1, maximum 20.
- Weights for `k` paid places: `w_i = (k + 1 - i)^2` (top-heavy). Examples: k=2 gives 80/20, k=3 gives 64/29/7 (%).
- Prize `i = floor(prizePool × w_i / Σw)`; remainder to rank 1.
- Duel: `minEntries = maxEntries = 2`, k=1 (winner takes `pool - fee`). An exact score tie follows the general tie rule (both split `pool - fee`). Proposed; needs confirmation.
- Freeroll: no contract interaction; leaderboard only.

---

## 6. Feature flags

- `REAL_MONEY_MODE=false` (default, and the only allowed value in this prototype). Backend and frontend both refuse to start if it is `true`.
- `ALLOWED_CHAIN_IDS=84532,31337`. The deploy script and the API reject any other chain ID.
- `ENABLE_PAID_SUDOKU=false` (hard-coded off in v1).

See `LEGAL_NOTES.md`.

---

## 7. Pooker (Season 5 research note) — what is private

**Problem:** Public checkers on a transparent chain leaks the whole army. Fog-of-war only works if far pieces are **encrypted** (`euint8`) and decrypt is **ACL-gated**.

**Encrypt first:** all occupied cells at match start (typically 24). Reason: explorer / bystanders must not read piece codes.

**Decrypt later (browser only):**
- Own army + contact-adjacent enemies (free vision).
- **Peek:** opponent’s last move trail (`from`, `to`, capture) — yellow glow. Not the old mid-board battle line.
  - Practice: chips (`GLIMPSE_COST`).
  - On-chain: `peekMoveTrail` payable `PEEK_FEE = 0.0005 ETH` so Peek has a real Sepolia cost; emit `Peeked` so the table can notify.

**Moves:** UI must not wait on encrypt; background reseal keeps the chain honest without stalling play.

Docs: `POOKER.md`, `FRONTEND.md`, architecture diagrams in `ARCHITECTURE.md` §8.
