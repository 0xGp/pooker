// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint8, ebool, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * Ciphercheck — fog-of-war draughts on Zama FHEVM (Season 5).
 *
 * Enemy cell occupancy stays encrypted. Vision probes adjacent to the
 * mover's public pieces; only those cells become publicly decryptable.
 * Classic public-board checkers is intentionally NOT the model — see docs/CIPHERCHECK.md.
 */
contract Ciphercheck is ZamaEthereumConfig {
    uint8 public constant BOARD = 8;
    uint8 public constant CELLS = 64;

    /// @dev 0 empty, 1 man, 2 king (side owned by seat mapping)
    mapping(uint256 => mapping(uint8 => euint8)) private enemyBoard; // match => cell => piece for the opponent-of-viewer abstraction
    mapping(uint256 => address) public player1;
    mapping(uint256 => address) public player2;
    uint256 public nextMatchId;

    event MatchCreated(uint256 indexed matchId, address player1);
    event Joined(uint256 indexed matchId, address player2);
    event VisionOpened(uint256 indexed matchId, address viewer, uint8 cell);

    function createMatch() external returns (uint256 matchId) {
        matchId = nextMatchId++;
        player1[matchId] = msg.sender;
        emit MatchCreated(matchId, msg.sender);
    }

    function joinMatch(uint256 matchId) external {
        require(player1[matchId] != address(0), "no match");
        require(player2[matchId] == address(0), "full");
        require(msg.sender != player1[matchId], "self");
        player2[matchId] = msg.sender;
        emit Joined(matchId, msg.sender);
    }

    /** Seal one enemy-facing cell for the caller (0/1/2). */
    function sealCell(uint256 matchId, uint8 cell, externalEuint8 value, bytes calldata inputProof) external {
        require(cell < CELLS, "cell");
        require(msg.sender == player1[matchId] || msg.sender == player2[matchId], "seat");
        euint8 enc = FHE.fromExternal(value, inputProof);
        enemyBoard[matchId][cell] = enc;
        FHE.allowThis(enc);
    }

    /**
     * Open vision on a cell adjacent to a known friendly piece.
     * MVP: caller asserts adjacency off-chain; production should bind to onchain friendly coords.
     */
    function revealAdjacent(uint256 matchId, uint8 cell) external {
        require(cell < CELLS, "cell");
        require(msg.sender == player1[matchId] || msg.sender == player2[matchId], "seat");
        euint8 enc = enemyBoard[matchId][cell];
        FHE.allow(enc, msg.sender);
        emit VisionOpened(matchId, msg.sender, cell);
        void BOARD;
    }

    /** Encrypted non-empty check for capture landing validation (handle returned to caller flow). */
    function isOccupied(uint256 matchId, uint8 cell) external returns (ebool occupied) {
        euint8 enc = enemyBoard[matchId][cell];
        occupied = FHE.ne(enc, FHE.asEuint8(0));
        FHE.allowThis(occupied);
        FHE.allow(occupied, msg.sender);
    }
}
