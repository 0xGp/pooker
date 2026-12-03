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
| Contract | `0x00B2171C381393C53f241bD6F45925D42614aC00` (see `fhe/DEPLOYED_SEPOLIA.txt`) |
| Repo | https://github.com/0xGp/pooker |
| Docs | `docs/POOKER.md`, `docs/RESEARCH.md`, `docs/FRONTEND.md` |
| How-to stills | `docs/assets/howto/` (for slides / B-roll only — **not** the submission video) |
| Live demo | https://pooker-gamma.vercel.app |

## 3-minute video script (simple speech — say this on camera)

Use plain words. Show **https://pooker-gamma.vercel.app**. Real person only — no AI voice / avatar. Do **not** submit the howto MP4 as the pitch.

**Memory aids**
- **Confidential:** the far army is a secret until contact or Peek.
- **Entertaining:** hide-and-seek checkers + yellow Peek + jumps.
- **Litmus:** if a public explorer showed every enemy piece, this game would not exist.

### 0:00–0:25 · What is this?
**Say:**  
“Hi, I’m [name]. This is **Pooker**.  
It’s checkers — but you can’t see the whole enemy army.  
Far pieces stay hidden. That secret is the whole point.  
If everyone could see every piece on a public explorer, this game would be boring — there would be nothing to hide.”

**Show:** Face cam → live site.

### 0:25–0:50 · Why it’s confidential
**Say:**  
“Normal checkers is public. Both players see everything.  
Pooker keeps the far army locked with Zama encryption on Sepolia.  
You only see what you’re close to — or what you pay to Peek.  
So the board is a real secret, not just a dark filter in the browser.”

**Show:** How to play → board → lock → Peek (quick flip).

### 0:50–2:00 · Why it’s fun (play it)
**Say:**  
“It’s fun because it feels like hide-and-seek on a checkers board.  
You push forward. Suddenly an enemy shows up. You jump.  
If you need a hint, you Peek their last move — yellow glow — and they get told you looked.  
That tension — ‘what’s hiding over there?’ — is the entertainment.”

**Do:**
1. **Choose table → Practice**
2. Point: “My gold pieces. Their far pieces? Empty fog.”
3. Move 1–2 times toward the middle
4. After the computer moves, hit **Peek**
5. Point at the yellow trail: “Only their last move. Not the whole army.”

### 2:00–2:35 · Tech in plain English
**Say:**  
“Under the hood we seal twenty-four pieces on-chain.  
Contact opens what you’re allowed to see.  
Peek opens just the last trail — and on encrypted tables it costs a tiny bit of Sepolia ETH.  
Guests can watch a live Practice table from above, but the private game still matters for the players.”

**Show:** Encrypted **vs Computer** “private · ready” for a few seconds, **or** contract `0x00B217…` for 5s. Guest tab only if time left.

### 2:35–3:00 · Close
**Say:**  
“So Pooker is confidential because the enemy army stays encrypted until the rules open it.  
It’s entertaining because fog, Peek, and captures make every move a little mystery.  
Try it at pooker-gamma.vercel.app. Code on GitHub — 0xGp/pooker.  
Thanks Zama.”

**Show:** URL on screen. Stop under 3:00.

## Form fields (fill with)

- Project name: **Pooker**  
- One-liner: Fog-of-war checkers — Peek the last move trail; far army stays encrypted on Zama FHEVM.  
- Demo URL: `https://pooker-gamma.vercel.app`  
- Repo: `https://github.com/0xGp/pooker`  
- Contract (Sepolia): `0x00B2171C381393C53f241bD6F45925D42614aC00`  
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
NEXT_PUBLIC_POOKER_ADDRESS=0x00B2171C381393C53f241bD6F45925D42614aC00
NEXT_PUBLIC_SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com
POOKER_DEPLOYER_PRIVATE_KEY=…   # server-only gas sponsor — keep private
```

Optional: `NEXT_PUBLIC_ZAMA_RELAYER_URL=https://relayer.testnet.zama.org`
