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

## 3-minute video script (say this on camera)

**0:00–0:20 · Hook + litmus**  
“I’m 0xGp. This is **Pooker** — fog-of-war checkers on Zama.  
**If a public explorer showed every enemy piece, this game would not exist.**”

**0:20–0:50 · Show How to play**  
Open the live site → How to play steps: board → move → lock → yellow Peek → win.  
One line: “You always see Gold. Far Gray stays hidden until contact — or Peek.”

**0:50–1:50 · Encrypted round (hero)**  
1. Connect MetaMask **or** system wallet (sponsored gas).  
2. Choose table → **vs Computer** (encrypted).  
3. Wait for **Encrypting / private · ready** — say: “**24 pieces**, one `inputProof`, sealed on Sepolia.”  
4. Make 1–2 Gold moves. Point at fog: “Explorer still can’t dump the Gray army.”  
5. Let Computer move → hit **Peek (−0.0005 ETH)** → yellow trail.  
6. Say: “Peek only opens their last move trail. They get notified.”

**1:50–2:20 · Optional bird’s-eye (keep short)**  
“Guests map onto any **active** Computer or PvP table, see both armies, and chat as Guest #N — players never see gallery chat. If nothing’s live, the board says no games are available. Encrypted tables still keep the far army locked.”

**2:20–2:50 · Close**  
Show contract address / Sepolia tx if you have one.  
Repeat litmus. “Repo and docs in the form. Thanks Zama.”

**Do not** submit the slideshow MP4 as the pitch — judges reject AI / non-real-person video. Use it only as a storyboard.

## Form fields (fill with)

- Project name: **Pooker**  
- One-liner: Fog-of-war checkers — Peek the last move trail; far army stays encrypted on Zama FHEVM.  
- Demo URL: *(your Vercel / live URL)*  
- Repo: `https://github.com/0xGp/pooker`  
- Contract (Sepolia): `0x00B2171C381393C53f241bD6F45925D42614aC00`  
- Video: YouTube / Loom / Drive link (public)  
- X post: thread with demo GIF + litmus line + links  

## X thread starter

1/ Pooker — fog checkers that **only work** because the far army stays encrypted on @zama_fhe.  
Litmus: if the explorer showed every Gray piece, there is no game.  

2/ Seal **24** pieces with one input proof → play → Peek last-move trail (yellow) for a little Sepolia.  

3/ Demo: *(live URL)* · Repo: github.com/0xGp/pooker · Season 5 Confidential Gaming  

## Local → live env (Vercel)

Set on the host (Production):

```bash
NEXT_PUBLIC_POOKER_ADDRESS=0x00B2171C381393C53f241bD6F45925D42614aC00
NEXT_PUBLIC_SEPOLIA_RPC=https://ethereum-sepolia-rpc.publicnode.com
POOKER_DEPLOYER_PRIVATE_KEY=…   # server-only gas sponsor — keep private
```

Optional: `NEXT_PUBLIC_ZAMA_RELAYER_URL=https://relayer.testnet.zama.org`
