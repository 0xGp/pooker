# Season 5 FHE contracts (Zama)

Solidity stubs for Sepolia via Zama FHEVM.

## Setup

```bash
npx @fhevm/hardhat-template
# copy Cipherfleet.sol and/or Cipherdraft.sol under contracts/
npx hardhat test
npx hardhat deploy --network sepolia
```

Docs: https://docs.zama.org/protocol/solidity-guides/getting-started/quick-start-tutorial

## Cipherfleet (Sudoku Battleship)

| Game action | FHE op |
| --- | --- |
| Seal fleet cell | `FHE.fromExternal` → `euint8` (0 water, 1–9 digit) |
| Fire | `FHE.ne` + `FHE.select` → public result code |
| Hit digit | `FHE.allow` → attacker decrypts Relic clue |

## Cipherdraft (sealed draft)

| Game action | FHE op |
| --- | --- |
| Lock pick + priority | `FHE.fromExternal` → two `euint8` |
| Collision | `FHE.eq(p1Pick, p2Pick)` |
| Priority winner | `FHE.gt` + `FHE.select` |
| Tie-break | `FHE.rand*` (next revision) |

## Ciphercheck (fog checkers)

| Game action | FHE op |
| --- | --- |
| Seal enemy cell | `FHE.fromExternal` → `euint8` (0/1/2) |
| Vision open | `FHE.allow` on adjacent cells only |
| Capture check | `FHE.ne(cell, 0)` under encryption |

Local mocks: `/play/cipherfleet`, `/play/cipherdraft`, `/play/ciphercheck`.
