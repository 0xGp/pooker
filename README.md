# Seedrush

Classic 2D mini-games with seeded, replay-verified runs. Play free with no wallet, or enter a game's daily vault with test ETH: everyone in the vault plays the same secret seed, and the top three scores of the day split the pool 60/25/15 after a 7% platform fee.

> **Testnet prototype. Not audited. Not for real funds.** Paid vaults run on Base Sepolia (84532) or local Anvil (31337) only; the contract refuses any other chain. See [docs/LEGAL_NOTES.md](docs/LEGAL_NOTES.md).

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Research and architecture | Done: [RESEARCH](docs/RESEARCH.md), [ARCHITECTURE](docs/ARCHITECTURE.md), [LEGAL_NOTES](docs/LEGAL_NOTES.md), [OPEN_QUESTIONS](docs/OPEN_QUESTIONS.md) |
| 2 | Deterministic engine + Blockfall (Tetris-style) free play | Done |
| 3 | `SeedrushVault` contract + Foundry unit, fuzz and invariant tests | Done |
| 4 | SIWE, paid tickets, ranked runs, settler, vaults page; verified end to end on Anvil | Done (Base Sepolia deploy pending) |
| 5 | Paddle Duel, Sudoku, Snake (free play and daily vaults) | Done |
| 6 | Polish | Not started |

## Layout

```
apps/web/          Next.js 16 App Router: UI, route handlers, Canvas renderer, SQLite
packages/engine/   Pure deterministic game logic, sfc32 PRNG, replay verifier, golden test vectors
contracts/         Foundry project: SeedrushVault.sol, tests, deploy script, ABI export
docs/              Research, architecture, legal notes, open questions
```

## Requirements

- Node.js 22.12+ (developed on 24) and pnpm 10 (`corepack enable` or the version in `package.json`).
- Foundry for the contracts (`curl -L https://foundry.paradigm.xyz | bash && foundryup`). If `forge` is not on your PATH, use `~/.foundry/bin/forge`.

## Commands

```bash
pnpm install                       # install the workspace
pnpm dev                           # run the web app at http://localhost:3000
pnpm lint                          # ESLint (bans clocks, Math.random and imprecise Math in the engine)
pnpm typecheck                     # tsc across packages
pnpm --filter @skill-arena/engine test        # engine unit, determinism and tamper tests (Vitest)
pnpm --filter @skill-arena/engine gen:vectors # regenerate golden vectors (only when the ruleset changes)
pnpm --filter @skill-arena/web build          # production build
pnpm --filter @skill-arena/web exec playwright install chromium firefox webkit   # one-time
pnpm test:e2e                      # browser determinism + play-through in Chromium, Firefox, WebKit
pnpm --filter @seedrush/contracts test        # forge test (unit, fuzz, invariant)
pnpm --filter @seedrush/contracts abi         # rebuild and write apps/web/lib/vault-abi.ts
```

## Paid vaults on a local chain

```bash
anvil                                                         # terminal 1
cd contracts && DEPLOYER_PRIVATE_KEY=<anvil key 0> OPERATOR_ADDRESS=<anvil account 9> CHALLENGE_DELAY=600 \
  forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

Then create `apps/web/.env.local` from the "Web" section of [.env.example](.env.example) with `NEXT_PUBLIC_CHAIN_ID=31337`, the deployed address, and `NEXT_PUBLIC_DEV_WALLET_KEYS` set to a few Anvil keys (the header then offers "Dev account" wallets, no extension needed). Restart `pnpm dev`.

To finish a day locally, move chain time past 00:00 UTC and run the settler:

```bash
cast rpc evm_increaseTime 86400 && cast rpc evm_mine
curl -X POST -H "authorization: Bearer $SETTLE_SECRET" http://localhost:3000/api/admin/settle
cast rpc evm_increaseTime 601 && cast rpc evm_mine            # past the challenge delay, then claim on /vaults
```

On Base Sepolia, run the same settle call from a scheduler a few minutes after 00:00 UTC.

## How fairness works

1. A run starts from a 32-byte seed. The seed drives sfc32, which deals pieces from a 7-bag.
2. The simulation advances in fixed 60 Hz ticks using integer math only.
3. The client records inputs with their tick. At the end, the Next.js server replays the log from the seed and stores the score only when the score and state hash match.
4. Ranked vault runs also use a secret per-day seed handed out only after the on-chain entry, one run per wallet per day, no pause, and a real-time pacing check. The seed is published when the day ends.
5. The same golden vectors are checked in Node (Vitest) and in Chromium, Firefox and WebKit (Playwright, via `/selftest`).

Replay verification proves a score matches its inputs. It does not prove a human produced them; see the bot-risk notes in [docs/OPEN_QUESTIONS.md](docs/OPEN_QUESTIONS.md).

"Blockfall" is an original name for a falling-block game; this project is not affiliated with The Tetris Company.
