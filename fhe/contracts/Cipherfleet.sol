// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint8, ebool, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * Cipherfleet — Sudoku-Battleship on Zama FHEVM (Season 5).
 *
 * Board cells are euint8: 0 = water, 1–9 = ship digit (from a Sudoku solution).
 * fire() computes hit under encryption and exposes only a public result code.
 * On hit, the attacker is allowed to user-decrypt that cell's digit (Relic clue).
 *
 * Deploy with the official Hardhat FHEVM template and ZamaEthereumConfig for Sepolia.
 * See docs/CIPHERFLEET.md.
 */
contract Cipherfleet is ZamaEthereumConfig {
    uint8 public constant BOARD = 9;
    uint8 public constant CELLS = 81;

    /// @dev 0 = miss, 1 = hit (digit allowed to attacker), 2 = already fired
    uint8 public constant CODE_MISS = 0;
    uint8 public constant CODE_HIT = 1;
    uint8 public constant CODE_REPEAT = 2;

    struct Match {
        address player1;
        address player2;
        bool p1Ready;
        bool p2Ready;
        bool started;
        bool ended;
        address winner;
        address turn;
    }

    mapping(uint256 => Match) public matches;
    mapping(uint256 => mapping(address => euint8[81])) private boards;
    mapping(uint256 => mapping(address => mapping(uint8 => bool))) public fired;
    uint256 public nextMatchId;

    event MatchCreated(uint256 indexed matchId, address player1);
    event Joined(uint256 indexed matchId, address player2);
    event BoardSealed(uint256 indexed matchId, address player);
    event Fired(uint256 indexed matchId, address attacker, uint8 cell, euint8 resultCode);
    event MatchEnded(uint256 indexed matchId, address winner);

    function createMatch() external returns (uint256 matchId) {
        matchId = nextMatchId++;
        Match storage m = matches[matchId];
        m.player1 = msg.sender;
        m.turn = msg.sender;
        emit MatchCreated(matchId, msg.sender);
    }

    function joinMatch(uint256 matchId) external {
        Match storage m = matches[matchId];
        require(m.player1 != address(0), "no match");
        require(m.player2 == address(0), "full");
        require(msg.sender != m.player1, "self");
        m.player2 = msg.sender;
        emit Joined(matchId, msg.sender);
    }

    /**
     * Seal one cell. Call 81 times or batch off-chain packing in a later revision.
     * value: external encrypted 0 (water) or 1–9 (ship digit).
     */
    function sealCell(uint256 matchId, uint8 cell, externalEuint8 value, bytes calldata inputProof) external {
        require(cell < CELLS, "cell");
        Match storage m = matches[matchId];
        require(msg.sender == m.player1 || msg.sender == m.player2, "seat");
        euint8 enc = FHE.fromExternal(value, inputProof);
        boards[matchId][msg.sender][cell] = enc;
        FHE.allowThis(enc);
    }

    function markReady(uint256 matchId) external {
        Match storage m = matches[matchId];
        if (msg.sender == m.player1) m.p1Ready = true;
        else if (msg.sender == m.player2) m.p2Ready = true;
        else revert("seat");
        if (m.p1Ready && m.p2Ready) {
            m.started = true;
            emit BoardSealed(matchId, msg.sender);
        }
    }

    /**
     * Fire at opponent cell. Returns encrypted result code (miss/hit/repeat).
     * Caller should request public decrypt of the code; on hit, also user-decrypt boards[victim][cell].
     */
    function fire(uint256 matchId, uint8 cell) external returns (euint8 resultCode) {
        require(cell < CELLS, "cell");
        Match storage m = matches[matchId];
        require(m.started && !m.ended, "state");
        require(msg.sender == m.turn, "turn");
        address victim = msg.sender == m.player1 ? m.player2 : m.player1;
        require(victim != address(0), "victim");

        if (fired[matchId][msg.sender][cell]) {
            resultCode = FHE.asEuint8(CODE_REPEAT);
            FHE.allowThis(resultCode);
            FHE.allow(resultCode, msg.sender);
            return resultCode;
        }
        fired[matchId][msg.sender][cell] = true;

        euint8 occ = boards[matchId][victim][cell];
        ebool isShip = FHE.ne(occ, FHE.asEuint8(0));
        resultCode = FHE.select(isShip, FHE.asEuint8(CODE_HIT), FHE.asEuint8(CODE_MISS));
        FHE.allowThis(resultCode);
        FHE.makePubliclyDecryptable(resultCode);

        // On hit path the attacker may user-decrypt the digit; ACL is granted unconditionally
        // but water cells decrypt to 0 so no fleet layout leaks beyond the public hit/miss code.
        FHE.allow(occ, msg.sender);

        m.turn = victim;
        emit Fired(matchId, msg.sender, cell, resultCode);
    }

    function claimWin(uint256 matchId) external {
        Match storage m = matches[matchId];
        require(m.started && !m.ended, "state");
        require(msg.sender == m.player1 || msg.sender == m.player2, "seat");
        // MVP: winner declared client-side after sink/relic; production should prove under FHE.
        m.ended = true;
        m.winner = msg.sender;
        emit MatchEnded(matchId, msg.sender);
    }
}
