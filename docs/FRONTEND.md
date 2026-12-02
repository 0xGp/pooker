# Pooker frontend

Home UI: `apps/web/components/ciphercheck/PookerConfidential.tsx`  
Styles: `ciphercheck.css` · FHE client: `apps/web/lib/pooker-fhe.ts`

## Landing

1. **Showcase modal** on first load — live board screenshot + Peek yellow-glow art (`/pooker/board.png`, `/pooker/peek-glow.jpg`) with short beats (Move / Lock / Peek / Win).  
2. **Choose table** cabinet rises from the bottom — bird’s-eye of modes.  
3. Wallet: **Connect MetaMask** or **Let system handle wallet** (sponsored Sepolia gas).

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
| vs Computer | `createSoloMatch` + seal all pieces |
| Random table | `createMatch` → wait join → seal |
| Invite friend | share match # → join → host seals |
| Practice | local fog only |

## Litmus in the UI

Public chain / explorer must not dump the far army. Only ACL-allowed cells decrypt in the browser.
