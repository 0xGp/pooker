# Seedrush: Architecture

> Testnet prototype. Not audited. Not for real funds. Paid vaults run on Base Sepolia (84532) or local Anvil (31337) only.

## 1. Components

```mermaid
flowchart LR
  subgraph Browser
    UI["apps/web<br/>Next.js App Router<br/>Canvas renderer"]
    ENG1["packages/engine<br/>(same code as server)"]
    W["Wallet<br/>(injected EIP-1193, or Anvil dev keys)"]
    UI --> ENG1
    UI <-->|"viem"| W
  end

  subgraph Server["apps/web (Node runtime)"]
    API["Route handlers"]
    ENG2["packages/engine<br/>headless replay verifier"]
    SET["POST /api/admin/settle<br/>(cron, Bearer SETTLE_SECRET)"]
    API --> ENG2
  end

  DB[("SQLite<br/>apps/web/data/free-runs.sqlite<br/>free runs, nonces, sessions,<br/>paid tickets, paid runs, settlements")]

  subgraph Chain["Base Sepolia 84532 / Anvil 31337"]
    V["SeedrushVault.sol"]
  end

  OPK["Operator key<br/>(hot, testnet env var)"]
  OWK["Owner key<br/>(hardware wallet / Safe)"]

  UI <-->|"HTTPS JSON<br/>SIWE session cookie"| API
  W -->|"enter() / claim() / refund()"| V
  API -->|"today(), getVault(), hasEntered()"| V
  API <--> DB
  SET <--> DB
  SET --> OPK
  OPK -->|"submitResults() / cancel()"| V
  OWK -->|"revokeResults() / pause() / withdrawFees() / setOperator()"| V
```

Trust boundaries:

- **Browser** is untrusted. It never decides a score; it only submits inputs.
- **Server** is trusted for scoring and ranking, but it **never holds player funds**. Its worst case (through the operator key) is posting the wrong top three, which the challenge delay and the owner's `revokeResults` bound.
- **Contract** is the only custodian. Every ETH exit is a pull by the recipient.

## 2. Monorepo layout

```
apps/web/          Next.js 16 App Router: UI, route handlers (the HTTP API), Canvas games, SQLite
packages/engine/   Pure deterministic games (tetris, pong, sudoku, snake), PRNG, replay verifier
contracts/         Foundry: src/SeedrushVault.sol, unit/fuzz/invariant tests, script/Deploy.s.sol
docs/              Research, architecture, legal notes, open questions
```

Dependency rule: `engine` has no dependencies on DOM, Node, or network. `web` depends on `engine` and on the ABI that `contracts` exports to `apps/web/lib/vault-abi.ts` (`pnpm --filter @seedrush/contracts abi`).

## 3. Daily vaults

- One vault per game per UTC day, keyed `(game, day)` with `day = block.timestamp / 1 days`. Game ids: Blockfall 1, Paddle Duel 2, Sudoku 3, Snake 4 (never renumber).
- `enter(game)` takes the exact entry fee, once per wallet per day. The first entry snapshots the fee and `feeBps` for that vault.
- After the day ends the operator posts 1 to 3 distinct entrants with `submitResults`. The contract computes prizes itself: 2nd gets 25% and 3rd gets 15% of `pool - fee`, 1st gets the rest (60% plus rounding). Missing places fold into 1st.
- Claims open `challengeDelay` after results (bounded 10 minutes to 7 days). The owner can `revokeResults` or `cancel` during the window.
- `cancel` opens refunds. Anyone may cancel a finished day with fewer than 2 entries, or one with no results 7 days after it ended; the operator or owner may cancel any open finished day. `refund` works even while paused.
- Unclaimed prizes can be swept to fees after 90 days. Invariant: `balance == totalLiabilities + accruedFees` (checked by the invariant test).

There is no Merkle tree: with a fixed top-three split the contract can compute every prize, which removes a whole class of operator mistakes.

## 4. Paid run flow

```mermaid
sequenceDiagram
  autonumber
  actor P as Player
  participant Web as apps/web UI
  participant W as Wallet
  participant API as apps/web routes
  participant DB as SQLite
  participant V as SeedrushVault

  P->>Web: Connect wallet
  Web->>API: GET /api/auth/nonce
  Web->>W: sign SIWE message (domain, chainId, nonce)
  Web->>API: POST /api/auth/verify
  API->>DB: mark nonce used, create session
  API-->>Web: Set-Cookie seedrush_session (httpOnly)

  P->>Web: Pay today's entry
  Web->>W: enter(game) with exact entryFee
  W->>V: tx

  P->>Web: Start ranked run
  Web->>API: POST /api/paid/tickets {game}
  API->>V: today(), hasEntered(game, day, wallet)
  API->>DB: one ticket per (game, day, wallet), expires after run length + 90 s
  API-->>Web: ticket + secret seed HMAC(SEED_SECRET, game, day)

  P->>Web: Play (no pause, inputs recorded)
  Web->>API: POST /api/paid/runs {ticket, log, claim}
  API->>DB: spend ticket (first submission only)
  API->>API: replay, check score + hash, ticks ≤ wall-clock since issue + 3 s
  API->>DB: verified or rejected run

  Note over API,V: After 00:00 UTC (chain time)
  API->>DB: rank verified runs (score desc, finished_at asc)
  API->>V: submitResults(game, day, top3) or cancel(game, day)
  Note over V: claimsOpenAt = now + challengeDelay

  P->>Web: Open /vaults
  Web->>W: claim(game, day) or refund(game, day)
  W->>V: tx (nonReentrant, pull payment)
```

The paid day comes from the contract's `today()`, never the server clock, so the server and contract always agree on which vault a run belongs to. The seed for a day is published (`GET /api/vaults/:game/:day`) once that day is over, so anyone can replay the winning runs.

The settler waits while any ticket for the day is still open and unexpired. It cancels a vault with fewer than 2 entries or no verified run.

## 5. Data model (SQLite)

| Table | Key columns |
| --- | --- |
| `free_runs` | free-play scores (replay-verified) |
| `siwe_nonces` | nonce PK, expires_at, used_at |
| `sessions` | id PK (random), wallet, expires_at |
| `paid_tickets` | id PK, game, day, wallet, issued_at, expires_at, consumed_at; unique (game, day, wallet) |
| `paid_runs` | ticket_id PK, game, day, wallet, status, reason, score, stat, hash, log, finished_at |
| `vault_settlements` | game, day, action (`results` / `cancel`), tx_hash, winners |

Seeds are never stored; they are recomputed from `SEED_SECRET`.

## 6. API surface

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/challenges/today` | none | free-play seed for a game |
| POST | `/api/free/runs/verify`, `/api/free/runs` | none | replay, then store |
| GET | `/api/leaderboards/:game` | none | `period=today\|random\|all` |
| GET | `/api/auth/nonce` | none | single use, short lived |
| POST | `/api/auth/verify` | none | SIWE; domain must match the Host header |
| GET / DELETE | `/api/auth/session` | session | current wallet / sign out |
| GET | `/api/vaults` | optional session | today's vaults plus the last week, with your status |
| GET | `/api/vaults/:game/:day` | none | verified runs; seed only for finished days |
| POST | `/api/paid/tickets` | session | requires on-chain entry; one ticket per day |
| POST | `/api/paid/runs` | session | spends the ticket, replays, ranks |
| POST | `/api/admin/settle` | Bearer `SETTLE_SECRET` | settles the last 7 finished days |

## 7. Environments

| Env | Chain | Contract | DB |
| --- | --- | --- | --- |
| local | Anvil 31337 | `forge script script/Deploy.s.sol --broadcast` | SQLite |
| testnet | Base Sepolia 84532 | same script with a testnet-only key | SQLite (single instance) |
| mainnet | **not supported** | constructor and deploy script refuse | n/a |

Run the settler from a scheduler shortly after 00:00 UTC, for example `curl -X POST -H "authorization: Bearer $SETTLE_SECRET" https://host/api/admin/settle`.

---

## 8. Pooker (Season 5) — encrypt, vision, Peek

```mermaid
flowchart TB
  subgraph Start["Match start"]
    W[Wallet connect or system wallet]
    E[Encrypt all pieces euint8]
    S[sealCells + markBoardSealed]
    W --> E --> S
  end

  subgraph Play["Play UI opens only after seal"]
    B[Fog board in browser]
    M[Move: UI instant]
    BG[Background applyMove encrypt]
    M --> BG
    B --> M
  end

  subgraph Peek["Peek last-move trail"]
    L[Opponent last from / to / capture]
    Y[Yellow glow on those cells]
    P{Mode?}
    C[Practice: spend coins]
    ETH[On-chain: pay 0.0005 ETH peekMoveTrail]
    D[Decrypt only trail cells]
    L --> P
    P --> C --> Y --> D
    P --> ETH --> Y --> D
  end

  S --> Play
  Play --> Peek
```

```mermaid
sequenceDiagram
  autonumber
  actor P as Player
  participant UI as PookerConfidential
  participant Eng as engine fog + lastMove
  participant FHE as @zama-fhe/sdk
  participant C as Pooker.sol

  P->>UI: Choose encrypted table
  UI->>FHE: encrypt 24 piece codes
  UI->>C: createSoloMatch / createMatch
  UI->>C: sealCells + markBoardSealed
  UI->>UI: Open board private ready

  P->>UI: Move
  UI->>Eng: apply local
  UI-->>P: Board updates now
  UI--)FHE: queueEncryptedMove background

  Note over P,C: After opponent moves
  P->>UI: Peek
  UI->>Eng: castGlimpse → trail cells
  alt Practice
    UI->>UI: coins − GLIMPSE_COST
  else On-chain
    UI->>C: peekMoveTrail value PEEK_FEE
    UI->>FHE: decrypt trail handles
  end
  UI-->>P: Yellow glow + pieces on trail
```

See also [`FRONTEND.md`](FRONTEND.md) and [`POOKER.md`](POOKER.md).
