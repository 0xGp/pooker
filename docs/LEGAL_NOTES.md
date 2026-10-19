# Legal and Compliance Notes

> **This is not legal advice.** It is an engineering summary of topics a qualified lawyer must review before any real-money operation. The author is not a lawyer.

> Seedrush is a **testnet prototype**. It is not audited and must not handle real funds.

## 1. Why this matters

Seedrush takes an entry fee and pays prizes from the pooled fees. In many jurisdictions, a contest with **consideration** (paying to enter), **prize** (something of value), and **chance** is regulated or prohibited as gambling. Being "skill-based" helps in some places but is not a universal exemption:

- Jurisdictions apply different tests (for example "predominance" of skill over chance, "material element" of chance, or "any chance"). A game with seeded randomness, such as the Tetris piece order, may be analysed differently from pure-skill puzzles, even though every player gets the same seed.
- Some jurisdictions restrict or ban paid skill contests entirely; others require licenses, registration, or bonding.
- Paying prizes in a cryptocurrency can bring in additional regimes: money transmission, virtual-asset service provider (VASP) rules, securities or commodities questions, tax reporting, and sanctions screening.
- Head-to-head duels with entry fees can be treated differently from pooled tournaments.
- The platform fee (rake) is often a key factor in how regulators characterise the activity.

## 2. Items a lawyer must review before any real-money launch

1. **Classification** of each game and tournament type (pool, duel, freeroll) in every target jurisdiction.
2. **Geo-blocking**: list of allowed and blocked jurisdictions; IP and other location checks; VPN policy; what happens to funds from blocked users.
3. **Age gate**: minimum age (often 18+, sometimes 21+) and how it is verified.
4. **KYC / AML**: identity checks, thresholds, transaction monitoring, record keeping, suspicious-activity reporting.
5. **Sanctions screening** of wallet addresses (for example OFAC lists) on entry and on claim.
6. **Licensing / registration** needs for the operator entity.
7. **Money transmission / VASP** status of the escrow and fee withdrawal design, even though it is non-custodial.
8. **Tax**: prize reporting obligations for winners and for the operator.
9. **Terms of Service and contest rules**: eligibility, rules per game, anti-cheat and disqualification policy, dispute process, unclaimed prize policy (currently: swept to platform after 90 days), refund policy, fee disclosure, limitation of liability.
10. **Privacy policy**: wallet addresses, IP addresses, input logs, and bot-detection data are personal data in some regimes (for example GDPR).
11. **Responsible gaming**: deposit and entry limits, self-exclusion, cooling-off periods.
12. **Consumer protection and advertising** rules for prize contests.
13. **Smart contract audit** by a professional firm, and an incident-response plan.
14. **Sponsor-funded freerolls**: these may still be regulated as sweepstakes or promotions.
15. **Trademarks and trade dress**: "Tetris" is a registered trademark of The Tetris Company, which also asserts rights in the game's look and feel. The prototype uses the original name "Blockfall" and its own visuals, but guideline mechanics (7-bag, SRS rotation, scoring table) should be reviewed for trade-dress risk before any public launch. The same check applies to "Pong" (Atari), hence "Paddle Duel".

## 3. Engineering controls in this repo

| Control | Status in prototype |
| --- | --- |
| `REAL_MONEY_MODE` feature flag | **Off by default.** Backend and frontend refuse to start if it is set to `true`. |
| Chain allowlist | Only Base Sepolia (`84532`) and Anvil (`31337`). The deploy script and the API reject any other chain ID. |
| Mainnet deployment | Not supported. No mainnet RPCs or keys in config. |
| Paid Sudoku | Hard-disabled (bot risk). |
| Geo-blocking, age gate, KYC, sanctions screening | **Not implemented.** Placeholders only. All are required before any real-money mode. |
| Testnet banner | Always visible in the UI: "Testnet prototype. Test ETH only. No real value." |

## 4. Wording rules for the product

- Never describe entry fees as "investments", or prizes as "returns" or "yield".
- Never promise winnings.
- Show the fee percentage and payout curve before every entry.
- Label all amounts as **test ETH** on testnet.
