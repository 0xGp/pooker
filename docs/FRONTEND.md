# Pooker frontend

Home UI: `apps/web/components/ciphercheck/PookerConfidential.tsx`  
Styles: `ciphercheck.css` · FHE client: `apps/web/lib/pooker-fhe.ts`

## Landing

1. **How to play** step carousel (1–5) with a visual each step: board shot → move glow demo → lock boxes → Peek yellow shot → win.  
2. Table **cabinet** opens on **Choose table**. Encrypted modes use a **system wallet** only (encrypt / decrypt / Peek fee in the background — no MetaMask mid-game).  
3. During play: turn banner on top of the board, **Captures** right pane, optional **Audius** bed music (`lib/pooker-music.ts`).  
4. Match end: CRT win / defeat splash over the board (`/pooker/win.jpg`, `/pooker/lose.jpg`) — also on bird’s-eye when Gold or Gray wins.

Research narrative (entertainment + Zama): [`RESEARCH.md`](RESEARCH.md).

## Encrypted match UX

- Board UI stays closed until seal finishes (**Encrypting the board** modal + progress).  
- When play opens: **Board encrypted · private · ready**.  
- Moves update the board **instantly**; on-chain encrypt syncs in the background (`queueEncryptedMove`). Console: `[Pooker FHE] ENCRYPT` / `DECRYPT`.

## Peek (last-move trail)

| Mode | Cost | What happens |
| --- | --- | --- |
| Practice | `GLIMPSE_COST` coins (25) | Yellow glow on opponent `from` / `to` / capture; fog opens those enemy cells for one turn |
| On-chain | `0.0005 ETH` (`PEEK_FEE`) | `peekMoveTrail(matchId, cells)` payable → `FHE.allow` those cells → browser decrypts → yellow glow |

- Disabled until the opponent has moved once.  
- Opponent gets a notify string (“paid to Peek the last move trail”).  
- **Not** middle-row / battle-line Peek anymore.

## Modes

| Card | Behavior |
| --- | --- |
| 🐦 Join as guest | Maps onto an **active** Computer (`cpu`) or filled PvP table · both armies · Guest #N gallery (shared realtime) · board cells assemble in |
| vs Computer | `createSoloMatch` + one `inputProof` seals all **24** pieces |
| Random table | `createMatch` → wait join → seal 24 |
| Invite friend | share match # → join → host seals 24 |
| Practice | Live CPU table (watchable). Same fog rules, no chain |

### Guest bird’s-eye

- Pool: `listLiveMatches` / `watchRandomLive` — **status = active** only. CPU tables, or PvP with human P1 + P2. Lobby / finished are skipped.  
- Prefer hottest table (most watchers) so guests share one gallery room.  
- Response includes `mode` (`cpu` | `pvp`) for the UI label.  
- If none are active: assemble animation still runs, then a centered board overlay — **No games are available**. Gallery stays closed until a table is joined.

## Litmus in the UI

Public chain / explorer must not dump the far army. Only ACL-allowed cells decrypt in the browser.
