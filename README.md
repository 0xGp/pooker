# Pooker

**Fog-of-war checkers** — far pieces stay hidden until you get close, or you pay to **Peek**.

Built by **[0xGp](https://github.com/0xGp)** for [Zama Season 5 · Confidential Gaming](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming).

![Pooker live UI](docs/assets/pooker-ui.png)

> Practice coins only — not real money. Sepolia / cUSDT path comes next.

## What is Pooker?

Pooker is English draughts with incomplete information:

- You always see **your** army.
- Enemy pieces stay **fogged** until they touch yours.
- Spend coins to **Peek** the middle battle line for one turn (opponent gets notified).
- Play **vs Computer**, **random online**, or let **guests** watch without the full board.
- Register a name → wallet is minted on your device (export the key anytime).

**Win** by capturing or trapping every enemy piece.

## How to play

1. Run the app (below) and open the play page.
2. Enter your name → **Start · mint wallet**.
3. Choose **vs Computer** or **Find random rival** (keep the worker running for matchmaking).
4. Tap a **Gold** piece, then a glowing square. Jumps are forced.
5. Optional: **Peek (−25)** to reveal the middle for one turn.
6. Use table chat while you play.

More detail: [`docs/POOKER.md`](docs/POOKER.md)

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
| Backend | SQLite · device wallets · queue · SSE |
| Coming | FHEVM on Sepolia · Peek / stakes in cUSDT |

## Litmus (Season 5)

If the explorer showed every enemy piece, **Pooker would not exist**.

---

© 0xGp · Pooker
