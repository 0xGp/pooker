# Zama Season 5 — submission pack (Pooker)

**Form:** [forms.zama.org · Season 5 Confidential Gaming](https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming)  
**Deadline:** 14 Dec 2026, 23:59 AOE  
**Post:** [Season 5 announcement](https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming)

## What they require

1. Smart contract + frontend (this repo)  
2. Working demo **on a public website**  
3. **3-minute real-person** video (no AI voice / AI avatar)  
4. X thread introducing the project  
5. Deployed on **Ethereum Sepolia** (FHEVM)

## Live pieces you already have

| Item | Value |
| --- | --- |
| Contract | `0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194` (see `fhe/DEPLOYED_SEPOLIA.txt`) |
| Repo | https://github.com/0xGp/pooker |
| Docs | `docs/POOKER.md`, `docs/RESEARCH.md`, `docs/FRONTEND.md` |
| How-to stills | `docs/assets/howto/` (for slides / B-roll only — **not** the submission video) |
| Live demo | https://pooker-gamma.vercel.app |

## 3-minute video script (simple speech — say this on camera)

Use plain words. Show **https://pooker-gamma.vercel.app**. **Real person only** — no AI voice / avatar.  
Do **not** submit the storyboard MP4 alone as the pitch (Zama rejects non-human video). Use it as a timing guide / B-roll under your face cam.

**Storyboard (exact 3:00 clock):** `docs/assets/howto/pooker-season5-3min-storyboard.mp4`  
Rebuild: `docs/assets/howto/build_demo3m.py`

**Memory aids**
- **Confidential:** the far army is a secret until contact or Peek.
- **Entertaining:** hide-and-seek checkers + yellow Peek + jumps.
- **Litmus:** if a public explorer showed every enemy piece, this game would not exist.

### Shot clock (match the storyboard + your voice)

| Clock | Scene | On screen | You say (simple) |
| --- | --- | --- | --- |
| **0:00–0:25** | Hook | Face → site / board still | “Hi, I’m [name]. This is **Pooker**. Checkers — but you can’t see the whole enemy army. Far pieces stay hidden. That secret is the point. If a public explorer showed every piece, this game would not exist.” |
| **0:25–0:50** | Confidential | How to play · **Lock** | “Normal checkers is public. Pooker locks the far army with Zama encryption on Sepolia. You only see what you’re close to — or what you pay to Peek. Real secret, not a dark filter.” |
| **0:50–1:10** | UI | How to play flip: Move | “Same UI every time: tap a Gold piece, then a glowing square. Jumps are forced. Kings fly.” |
| **1:10–1:40** | Practice fog | **Practice** board | “Open Choose table → Practice. Gold is mine. Far Gray looks empty — that’s fog. Hide-and-seek checkers.” |
| **1:40–2:00** | Move | 1–2 Gold moves | “I push forward. When I get close, enemies can appear. That’s the fun — tension every step.” |
| **2:00–2:20** | Peek | Yellow Peek trail | “After they move I Peek. Yellow trail shows only their last move — from, to, capture. They get told I looked. Not the whole army.” |
| **2:20–2:40** | Encryption | Encrypted vs Computer **or** lock still | “Encrypted tables seal twenty-four pieces on-chain first. Contact opens vision. On-chain Peek costs a little Sepolia ETH.” |
| **2:40–3:00** | Close | URL + win / guest optional | “So: confidential because the army stays encrypted until the rules open it. Entertaining because fog, Peek, and captures make every move a mystery. pooker-gamma.vercel.app · github.com/0xGp/pooker. Thanks Zama.” |

### Click path while recording (one take)
1. Open https://pooker-gamma.vercel.app  
2. **How to play** → Next through Lock + Move + Peek (keep under ~45s total)  
3. **Open table cabinet** → **Choose table** → **Practice**  
4. Make 1–2 moves → **Peek** when enabled  
5. Optional: start **Encrypted vs Computer** just long enough to show lock / private ready  
6. End on URL / win splash  

Stop at **3:00**. Do not explain other games.

## Form fields (fill with)

- Project name: **Pooker**  
- One-liner: Fog-of-war checkers — Peek the last move trail; far army stays encrypted on Zama FHEVM.  
- Demo URL: `https://pooker-gamma.vercel.app`  
- Repo: `https://github.com/0xGp/pooker`  
- Contract (Sepolia): `0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194`  
- Video: YouTube / Loom / Drive link (public)  
- X post: thread with demo GIF + litmus line + links  

## X thread starter

1/ Pooker — fog checkers that **only work** because the far army stays encrypted on @zama_fhe.  
Litmus: if the explorer showed every Gray piece, there is no game.  

2/ Seal **24** pieces with one input proof → play → Peek last-move trail (yellow) for a little Sepolia.  

3/ Demo: https://pooker-gamma.vercel.app · Repo: github.com/0xGp/pooker · Season 5 Confidential Gaming  

## Local → live env (Vercel)

Set on the host (Production):

```bash
NEXT_PUBLIC_POOKER_ADDRESS=0x8e9ae2f4b53c14b2c2ed3513b9fd8d71b33fb194
NEXT_PUBLIC_SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com
POOKER_DEPLOYER_PRIVATE_KEY=…   # server-only gas sponsor — keep private
```

Optional: `NEXT_PUBLIC_ZAMA_RELAYER_URL=https://relayer.testnet.zama.org`
