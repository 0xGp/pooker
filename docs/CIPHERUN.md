# Cipherun — Privacy Runner (Season 5)

**Status:** Flagship demo for judges who need a game they understand in seconds.  
**Play:** `/` (home)

## One-sentence pitch
You auto-run; **walls** need up/down skill; **red scanners** are the public chain — only an **FHE cloak** lets you slip past. If state were always public, scanners always win.

## How it works (judge UX)

| Control | Effect |
| --- | --- |
| ↑ / ↓ (or W/S) | Change lane — dodge gray walls |
| Hold Space (or Cloak button) | Spend cloak energy — encrypted hide |
| Blue orbs | Refill cloak |

### Obstacle meaning
- **Wall (gray)** — physical / always dodge with lanes. Skill.
- **Scanner (red EYE)** — explorer / public visibility. Needs cloak.
- **Orb (blue)** — energy for FHE hide.

### Confidentiality litmus
**Pass.** Public-on-explorer position = every scanner hits. Cloak is not cosmetics; it is the dodge.

## Why not Wordle-only for the video
Wordle + doc graph educates builders; runners communicate “fun + privacy shapes play” to any judge in &lt;30s. Cipherword academy can remain a secondary mode later.

## Sepolia path (next)
Seal `lane` + `cloak` as euint / ebool; scanners check `FHE.select` / `FHE.eq` under encryption; allow result only to the player.
