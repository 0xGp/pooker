# Open Questions, Assumptions, and Unverified Items

Updated: 2026-10-19. The HTTP API is Next.js route handlers in `apps/web`, not a Fastify app.

## A0. Daily vault decisions (2026-10-19, project owner)

These replace the tournament design in section A where they conflict (A1, A4, A5, A10, and Postgres in section B).

- **Name:** Seedrush.
- **Money:** test ETH on Base Sepolia (and local Anvil) before any mainnet discussion. The contract constructor refuses other chain ids.
- **Structure:** one vault per game per UTC day, instead of operator-created tournaments. Entry is paid once per wallet per day and buys one ranked run.
- **Payout:** top three, 60/25/15 of the pool after the platform fee (7% default, contract max 10%). Missing places fold into 1st. The contract computes prizes, so there is no Merkle tree and no `seedCommit`.
- **Ties:** the earlier verified finish ranks higher. Tied players do not split prizes.
- **Minimum:** fewer than 2 entrants means the vault is cancelled and everyone refunds.
- **Paid games:** all of them, including Sudoku, accepted with the known risk that a program solves Sudoku instantly. Paid Sudoku hides wrong digits until the run ends.
- **Stack:** viem directly (no wagmi or RainbowKit), SQLite (no Postgres), and a settle route called by a scheduler (no separate indexer worker).
- **Local testing:** `NEXT_PUBLIC_DEV_WALLET_KEYS` adds in-page Anvil wallets on chain 31337 only.

## A. Decisions

Resolved by the project owner on 2026-10-18: **A1** (add `maxEntries` and `seedCommit`), **A2/A4/A5/A6** (payout rules approved as proposed), **A3** (sweep unclaimed prizes to platform fees after 90 days). The rest stand as proposed defaults unless changed.

| # | Question | Proposed default |
| --- | --- | --- |
| A1 | `createTournament` gains two parameters beyond the spec: `maxEntries` (needed to cap duels at 2) and `seedCommit` (on-chain commitment to the tournament seed). OK? | Add both. |
| A2 | Contract enforces `totalPayout == pool - fee` (stricter than the spec's `<=`); rounding remainder goes to 1st place. OK? | Yes. |
| A3 | Unclaimed prizes after 90 days are swept into platform fees. Alternatives: roll into a future pool, or never expire. | Sweep after 90 days (refunds never expire). |
| A4 | Tie rule: tied players split their combined prizes; indivisible wei goes to the earliest verified submission. Duel ties split `pool - fee`. | Yes. |
| A5 | Payout curve: `ceil(15%)` of entrants paid (1 to 20), weights `(k+1-i)^2`. | Yes. |
| A6 | Default fee 7%, contract max 10%. | Yes. |
| A7 | Challenge delay 1 hour on testnet (contract bounds 10 min to 7 days). Results deadline 7 days. | Yes. |
| A8 | Phase 5 scope: Pong first, pinball deferred (float-free flipper physics is a large task). | Pong only in Phase 5. |
| A9 | Tetris v1 excludes T-Spins and perfect-clear bonuses. | Exclude, add later behind a ruleset version. |
| A10 | Wallet stack uses wagmi 2.x because RainbowKit 2.2.11 does not yet support wagmi 3. | Accept; revisit in Phase 6. |
| A11 | Repo lives at the workspace root (`games/`), not a nested `skill-arena/` folder. | Workspace root. |
| A12 | Pause scope: pause blocks `createTournament`, `enter`, `submitResults`, and `claim`; `refund` and permissionless `cancel` stay available. | Yes. |

## A2. Phase 2 implementation decisions (no action needed unless you disagree)

- The Tetris-style game is called **Blockfall** in the UI (trademark caution, see `LEGAL_NOTES.md` item 15). Internal module and ruleset ids stay `tetris` / `tetris-v1`.
- Ruleset `tetris-v1` values: DAS 10 ticks, ARR 2 ticks, soft drop 1 row per 2 ticks, lock delay 30 ticks with 15 move resets, gravity table from the guideline curve, no T-Spins, no perfect-clear bonus, 5-piece preview, hold.
- Input logs are capped at 4,000 key transitions and 14 per tick; the API will additionally cap request bodies at 64 KB.
- A no-op input (for example pressing Hold twice on one piece) legitimately leaves a run's result unchanged; the verifier accepts any log that reproduces the claimed score and state hash.
- Free-play scores are submitted to the Next.js server (`POST /api/free/runs`). The server replays the run and stores it in SQLite. The display name stays in `localStorage`.
- Free play can pause; tournament runs will not (the server enforces wall-clock pacing).
- Touch screens (`pointer: coarse`) get on-screen controls that feed the same input recorder as the keyboard, so touch runs replay and verify like keyboard runs: a button pad for Blockfall, swipes plus an arrow pad for Snake, drag-to-steer for Paddle Duel (with a dead zone so a resting finger does not flood the log), and a number pad for Sudoku (shown on every device).
- Paddle Duel ruleset `paddle-v1`: 240×160 court, 256 subpixels per pixel, literal bounce speeds, two-minute run. Score is points the player scored. The computer chases the ball's current height with a 10-tick delay, a slower paddle, and a seeded aim error.
- Sudoku ruleset `sudoku-v1`: one seeded puzzle, clues kept in the 24–40 band, accepted only when naked/hidden singles, pairs, and pointing solve it. Score is `100000 - ticks - 2000 × mistakes`, and only a finished grid is saved to the free board. (Paid Sudoku was later turned on; see A0.)
- Snake ruleset `snake-v1`: 24×18 grid whose edges wrap, start length 3, at most 2 queued turns (reversing is ignored). Each apple adds a segment and `10 × level` points; the level rises every 5 apples (max 5) and each level moves one tick faster (8 down to 4 ticks per cell). Running into your own body ends the run; moving into the cell the tail is leaving is safe. Five-minute cap.

## B. Things you need to provide

- **WalletConnect / Reown project ID** for RainbowKit (free). Injected wallets work without it during local development.
- A **Base Sepolia RPC URL** from a provider (the public `https://sepolia.base.org` is rate limited).
- A **testnet-only operator key** and a separate **owner key** with Base Sepolia test ETH. Never reuse a mainnet key.
- Permission to install **Foundry** (`curl -L https://getfoundry.sh/install | bash && foundryup`) and **Slither** (`brew install slither-analyzer`, or `uv`) at the start of Phase 3. Neither is installed now.
- Hosted Postgres for the testnet deployment (local Postgres is enough until Phase 4).

## C. Could not verify

| Item | Status |
| --- | --- |
| Exact Base Sepolia faucet URL | Base docs say "Base faucets" and the Circle faucet (for USDC) without a stable URL. Will be linked from the docs page, not hard-coded. |
| Base support for every Osaka opcode (Solidity 0.8.31+ default EVM target) | Not verified. Mitigation: set `evm_version = "cancun"` explicitly. |
| Exact latest Foundry version | Install docs reference v1.7.0 features; the version gets pinned in CI after install in Phase 3. |
| Behaviour of RPC providers and the indexer across the Base Sepolia **Denim** upgrade (2026-10-21 18:00 UTC, 200ms blocks, Flashblocks removed) | Scheduled per docs.base.org; not yet observed. The design avoids Flashblocks and paginates logs. |
| RainbowKit release with wagmi 3 support | Not released as of research date. |
| Bot-detection thresholds | Need real human free-play data; heuristics only log until calibrated. |
| Whether TypeScript 6.0 is supported by every Next.js 16 / ESLint plugin used | typescript-eslint supports `<6.1.0`; other plugins get checked when the workspace is installed in Phase 2. |

## D. Known residual risks (flagged now, not solved)

1. **Real-time AI bots in Tetris.** Replay verification proves the inputs produce the score; it cannot prove a human produced the inputs. Streaming and heuristics raise the cost but do not remove the risk. Phase 2 evidence: a ~100-line greedy test bot (`packages/engine/src/testing/planner-bot.ts`) survives the full 2 minutes on every seed tried, at about 2.5 pieces per second and 93k-119k points, with randomized timing. A competent human would struggle to match that. Paid Blockfall is not safe without strong bot mitigations.
2. **Seed sharing.** Everyone in a daily vault shares one seed (required for fairness). An entrant can leak it to someone who has not entered yet, who can then practice for the rest of the day. One run per entry limits the gain; nothing eliminates it. Paid Sudoku is the weakest case, since a leaked puzzle can be solved offline and replayed at human speed.
3. **Sybil entries.** One entry per address does not stop one person using many wallets. For skill pools this mostly harms the attacker (more fees), but in "top N%" curves it can shift the number of paid places.
4. **Operator trust.** The backend decides scores. The challenge window, public seed and log reveal, and owner revoke make cheating detectable and reversible, but the system is not trustless.
5. **Owner key powers.** The owner can pause claims indefinitely and sweep unclaimed prizes after 90 days. A Safe multisig with a timelock is recommended before anything beyond testnet.
6. **Legal.** See `LEGAL_NOTES.md`. Real-money mode is out of scope and disabled.
