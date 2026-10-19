# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Casual web-game players who want short, fair, skill-based competition. They pick a classic 2D game, play a fixed-length seeded run (Tetris-style first), and compare scores on a leaderboard. In a daily vault they connect a wallet, pay a small test-ETH entry once per day, and get one ranked run on a secret seed; in free play they need no wallet at all.

## Product Purpose

Seedrush lets players compete on identical seeded challenges where the score is the only thing that matters. Success means every player in a tournament gets exactly the same challenge, every score is re-verified by replay, and the top three of each daily vault pull their prize (60/25/15 after the platform fee) from the vault contract themselves.

## Positioning

Every run is deterministic and replay-verified: same seed, same pieces, same rules for everyone, and the server re-simulates every submitted run before it counts. Prizes come only from entry fees (minus a published platform fee); there is no token and no promised return.

## Operating Context

- Keyboard play in a desktop browser is the primary scene; the game screen must stay calm during a run (score and timer only).
- Vault flow: connect wallet, sign in with Ethereum, pay the day's entry, play one ranked run, wait for the day to end, claim or refund.
- Free-play needs no wallet. The Next.js server replays each run and stores the score on a shared leaderboard.

## Capabilities and Constraints

- Testnet only (Base Sepolia, local Anvil). Real-money mode is behind a disabled flag. The UI must always show a testnet notice.
- Games in order: Tetris-style (2-minute run), then Pong, then Sudoku (free-play only).
- Never describe entry fees as investments or prizes as returns; label amounts as test ETH.

## Brand Commitments

Binding visual direction from the owner's brief: early-2000s web game portal / Windows XP-era look, cleaned up. Flat 2D only; soft sky blue, silver-grey and white plus one accent for primary buttons and prize amounts; window-style panels with a blue title bar, small icon and 1px border; chunky bevelled buttons; Tahoma/Verdana for text and a pixel font (Press Start 2P) only for game titles and scores; 32x32 pixel-art game icons; red LCD-style prize counter; classic leaderboard table with gold/silver/bronze squares and the user's own row highlighted yellow; 8-bit sounds with an always-visible mute button. No 3D, neon glow, or dark crypto gradients.

## Evidence on Hand

No real players, scores, testimonials or partners exist yet. Do not fabricate any. Leaderboards start empty or with clearly labelled local data.

## Product Principles

1. Fairness is visible: show the seed, the rules version, and the verification result.
2. The game comes first: nothing moves or pops up during a run.
3. Plain money language: show fee, pool and payout curve before any entry.
4. Works without a wallet: free-play is a complete experience.

## Accessibility & Inclusion

Sufficient contrast, full keyboard control, visible focus states, and a mute control that is always reachable.
