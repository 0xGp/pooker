# Pooker

**Fog-of-war checkers** — far pieces stay hidden until you get close, or you **Peek** their last move trail (yellow glow).

Built by **[0xGp](https://github.com/0xGp)** for [Zama Season 5 · Confidential Gaming](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming).

![Pooker live UI](docs/assets/pooker-ui.png)

> Practice uses coins. Encrypted Peek pays a little Sepolia ETH. Not mainnet money.

## What is Pooker?

Pooker is fog draughts with flying kings (slide any diagonal) and incomplete information:

- You always see **your** army.
- Enemy pieces stay **hidden** until they touch yours.
- **Peek** buys vision on their **last move** (`from` / `to` / capture) — yellow glow; they get notified.
- Practice vs Computer locally, or lock the board with **Zama FHEVM** on Sepolia.

**Build rule:** keep it simple — core fog game E2E + contract + frontend. Cut extras until that works.

**Win** by capturing or trapping every enemy piece.

## How to play

1. Run the app (below) and open the home page.
2. Read the how-to modal → **Choose table** (cabinet rises from the bottom).
3. **Connect wallet** or **Let system handle wallet**.
4. Pick vs Computer / random / friend (encrypted) or Practice.
5. Tap a **Gold** piece, then a glowing square. Jumps are forced.
6. After they move: optional **Peek** (coins locally, or **−0.0005 ETH** on-chain) — yellow trail on those cells.

More: [`docs/POOKER.md`](docs/POOKER.md) · [`docs/FRONTEND.md`](docs/FRONTEND.md) · [`docs/RESEARCH.md`](docs/RESEARCH.md) · [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

## Quick start

```bash
pnpm install
pnpm --filter @skill-arena/web worker   # matchmaking (separate terminal)
CI=1 pnpm --filter @skill-arena/web dev # http://localhost:3000
```

Multiplayer backend tests:

```bash
pnpm --filter @skill-arena/web test
```

## Stack

| Layer | Tech |
| --- | --- |
| UI | Next.js · React |
| Engine | `@skill-arena/engine` (fog draughts) |
| FHE | `Pooker.sol` + `@zama-fhe/sdk` (encrypt / userDecrypt ACL handles on Sepolia) |
| Local multiplayer | SQLite (practice) · Sepolia for submit |

## Litmus (Season 5)

If the explorer showed every enemy piece, **Pooker would not exist**.

---

© 0xGp · Pooker
