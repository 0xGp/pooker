// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint8, ebool, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * Pooker — fog-of-war draughts on Zama FHEVM (Season 5).
 *
 * Keep it small (Chris): encrypted cells + allow vision + Peek + move updates.
 * Piece codes: 0 empty, 1/2 P1 man/king, 3/4 P2 man/king.
 * Explorer cannot dump the far army without ACL — that is the litmus.
 */
contract Pooker is ZamaEthereumConfig {
    uint8 public constant CELLS = 64;
    uint8 public constant NO_CAPTURE = 255;

    struct Match {
        address p1;
        address p2;
        address turn;
        bool sealedBoard;
        bool finished;
        address winner;
    }

    mapping(uint256 => Match) public matches;
    mapping(uint256 => mapping(uint8 => euint8)) private board;
    uint256 public nextMatchId;

    event MatchCreated(uint256 indexed matchId, address p1);
    event Joined(uint256 indexed matchId, address p2);
    event BoardSealed(uint256 indexed matchId);
    event VisionOpened(uint256 indexed matchId, address viewer, uint8 cell);
    event Peeked(uint256 indexed matchId, address viewer);
    event Moved(uint256 indexed matchId, address player, uint8 from, uint8 to, uint8 capture);
    event Finished(uint256 indexed matchId, address winner);

    function createMatch() external returns (uint256 matchId) {
        matchId = nextMatchId++;
        Match storage m = matches[matchId];
        m.p1 = msg.sender;
        m.turn = msg.sender;
        emit MatchCreated(matchId, msg.sender);
    }

    /** Solo / vs Computer FHE: same wallet is both seats so one player can seal + play. */
    function createSoloMatch() external returns (uint256 matchId) {
        matchId = nextMatchId++;
        Match storage m = matches[matchId];
        m.p1 = msg.sender;
        m.p2 = msg.sender;
        m.turn = msg.sender;
        emit MatchCreated(matchId, msg.sender);
        emit Joined(matchId, msg.sender);
    }

    function joinMatch(uint256 matchId) external {
        Match storage m = matches[matchId];
        require(m.p1 != address(0), "no match");
        require(m.p2 == address(0), "full");
        require(msg.sender != m.p1, "self");
        m.p2 = msg.sender;
        emit Joined(matchId, msg.sender);
    }

    function _seat(Match storage m) internal view {
        require(msg.sender == m.p1 || msg.sender == m.p2, "seat");
    }

    /**
     * Seal one cell (call 64× at setup, or as pieces change).
     * Client encrypts the piece code; contract stores euint8 and keeps ACL on itself.
     */
    function sealCell(uint256 matchId, uint8 cell, externalEuint8 value, bytes calldata inputProof) external {
        Match storage m = matches[matchId];
        require(m.p2 != address(0), "need p2");
        require(!m.finished, "done");
        require(cell < CELLS, "cell");
        _seat(m);

        euint8 enc = FHE.fromExternal(value, inputProof);
        board[matchId][cell] = enc;
        FHE.allowThis(enc);
        // Sealer can user-decrypt this handle (own army / empties they wrote).
        FHE.allow(enc, msg.sender);
    }

    /** Batch seal (shared inputProof for all handles in the encrypt call). */
    function sealCells(
        uint256 matchId,
        uint8[] calldata cells,
        externalEuint8[] calldata values,
        bytes calldata inputProof
    ) external {
        Match storage m = matches[matchId];
        require(m.p2 != address(0), "need p2");
        require(!m.finished, "done");
        require(cells.length == values.length && cells.length > 0, "len");
        _seat(m);

        for (uint256 i = 0; i < cells.length; i++) {
            uint8 cell = cells[i];
            require(cell < CELLS, "cell");
            euint8 enc = FHE.fromExternal(values[i], inputProof);
            board[matchId][cell] = enc;
            FHE.allowThis(enc);
            FHE.allow(enc, msg.sender);
        }
    }

    function markBoardSealed(uint256 matchId) external {
        Match storage m = matches[matchId];
        require(msg.sender == m.p1, "host");
        require(m.p2 != address(0), "need p2");
        m.sealedBoard = true;
        emit BoardSealed(matchId);
    }

    /** Open vision on one cell for the caller (contact / post-move). */
    function openVision(uint256 matchId, uint8 cell) external {
        Match storage m = matches[matchId];
        require(m.sealedBoard, "unsealed");
        require(cell < CELLS, "cell");
        _seat(m);

        euint8 enc = board[matchId][cell];
        FHE.allow(enc, msg.sender);
        emit VisionOpened(matchId, msg.sender, cell);
    }

    function openVisionBatch(uint256 matchId, uint8[] calldata cells) external {
        Match storage m = matches[matchId];
        require(m.sealedBoard, "unsealed");
        _seat(m);

        for (uint256 i = 0; i < cells.length; i++) {
            uint8 cell = cells[i];
            require(cell < CELLS, "cell");
            euint8 enc = board[matchId][cell];
            FHE.allow(enc, msg.sender);
            emit VisionOpened(matchId, msg.sender, cell);
        }
    }

    /** Sepolia fee to Peek an opponent's last-move trail (from / to / capture). */
    uint256 public constant PEEK_FEE = 0.0005 ether;

    /**
     * Peek: pay PEEK_FEE, then FHE.allow on the move-trail cells (max 3).
     * Yellow glow + decrypt those cells in the caller's browser — not the middle band.
     */
    function peekMoveTrail(uint256 matchId, uint8[] calldata cells) external payable {
        Match storage m = matches[matchId];
        require(m.sealedBoard, "unsealed");
        require(msg.value >= PEEK_FEE, "fee");
        require(cells.length > 0 && cells.length <= 3, "len");
        _seat(m);

        for (uint256 i = 0; i < cells.length; i++) {
            uint8 cell = cells[i];
            require(cell < CELLS, "cell");
            euint8 enc = board[matchId][cell];
            FHE.allow(enc, msg.sender);
            emit VisionOpened(matchId, msg.sender, cell);
        }
        emit Peeked(matchId, msg.sender);
    }

    /** @dev Legacy mid-row Peek — prefer peekMoveTrail. */
    function peekBattleLine(uint256 matchId) external {
        Match storage m = matches[matchId];
        require(m.sealedBoard, "unsealed");
        _seat(m);

        for (uint8 cell = 24; cell < 40; cell++) {
            euint8 enc = board[matchId][cell];
            FHE.allow(enc, msg.sender);
        }
        emit Peeked(matchId, msg.sender);
    }

    /**
     * Apply a move by resealing from/to/(optional) capture cells.
     * Legality stays in the app engine for v1; confidentiality is the onchain product.
     */
    function applyMove(
        uint256 matchId,
        uint8 fromCell,
        uint8 toCell,
        uint8 captureCell,
        externalEuint8 encFrom,
        externalEuint8 encTo,
        externalEuint8 encCapture,
        bytes calldata inputProof
    ) external {
        Match storage m = matches[matchId];
        require(m.sealedBoard && !m.finished, "state");
        require(msg.sender == m.turn, "turn");
        require(fromCell < CELLS && toCell < CELLS, "cell");
        _seat(m);

        euint8 f = FHE.fromExternal(encFrom, inputProof);
        euint8 t = FHE.fromExternal(encTo, inputProof);
        board[matchId][fromCell] = f;
        board[matchId][toCell] = t;
        FHE.allowThis(f);
        FHE.allowThis(t);
        // Mover may always see the landing cell.
        FHE.allow(t, msg.sender);

        if (captureCell != NO_CAPTURE) {
            require(captureCell < CELLS, "cap");
            euint8 c = FHE.fromExternal(encCapture, inputProof);
            board[matchId][captureCell] = c;
            FHE.allowThis(c);
        }

        address other = msg.sender == m.p1 ? m.p2 : m.p1;
        m.turn = other;
        emit Moved(matchId, msg.sender, fromCell, toCell, captureCell);
    }

    /** Encrypted non-empty probe (capture / contact helper). */
    function isOccupied(uint256 matchId, uint8 cell) external returns (ebool occupied) {
        Match storage m = matches[matchId];
        require(m.sealedBoard, "unsealed");
        require(cell < CELLS, "cell");
        _seat(m);
        occupied = FHE.ne(board[matchId][cell], FHE.asEuint8(0));
        FHE.allowThis(occupied);
        FHE.allow(occupied, msg.sender);
    }

    function getCell(uint256 matchId, uint8 cell) external view returns (euint8) {
        require(cell < CELLS, "cell");
        return board[matchId][cell];
    }

    function finish(uint256 matchId, address winner) external {
        Match storage m = matches[matchId];
        _seat(m);
        require(!m.finished, "done");
        require(winner == m.p1 || winner == m.p2, "winner");
        m.finished = true;
        m.winner = winner;
        emit Finished(matchId, winner);
    }
}
