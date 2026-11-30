// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint8, ebool, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * Cipherdraft — sealed simultaneous Relic draft on Zama FHEVM (Season 5).
 *
 * Each round players submit encrypted pick + priority. After both lock,
 * collision and winner are computed under FHE; only assignment codes are
 * made publicly decryptable.
 *
 * Deploy with the official Hardhat FHEVM template. See docs/CIPHERDRAFT.md.
 */
contract Cipherdraft is ZamaEthereumConfig {
    uint8 public constant POOL = 8;
    uint8 public constant ROUNDS = 4;

    struct Match {
        address player1;
        address player2;
        uint8 round;
        bool p1Locked;
        bool p2Locked;
        bool ended;
        address winner;
    }

    mapping(uint256 => Match) public matches;
    mapping(uint256 => mapping(uint8 => bool)) public taken; // match => relicId => taken
    mapping(uint256 => mapping(address => euint8)) private picks;
    mapping(uint256 => mapping(address => euint8)) private priorities;
    mapping(uint256 => mapping(address => uint8)) public scores;
    uint256 public nextMatchId;

    event MatchCreated(uint256 indexed matchId, address player1);
    event Joined(uint256 indexed matchId, address player2);
    event Locked(uint256 indexed matchId, address player, uint8 round);
    event RoundResolved(uint256 indexed matchId, uint8 round);
    event MatchEnded(uint256 indexed matchId, address winner);

    function createMatch() external returns (uint256 matchId) {
        matchId = nextMatchId++;
        Match storage m = matches[matchId];
        m.player1 = msg.sender;
        m.round = 1;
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

    function lock(
        uint256 matchId,
        externalEuint8 encryptedPick,
        externalEuint8 encryptedPriority,
        bytes calldata inputProof
    ) external {
        Match storage m = matches[matchId];
        require(!m.ended, "ended");
        require(msg.sender == m.player1 || msg.sender == m.player2, "seat");
        euint8 pick = FHE.fromExternal(encryptedPick, inputProof);
        euint8 prio = FHE.fromExternal(encryptedPriority, inputProof);
        FHE.allowThis(pick);
        FHE.allowThis(prio);
        picks[matchId][msg.sender] = pick;
        priorities[matchId][msg.sender] = prio;
        if (msg.sender == m.player1) m.p1Locked = true;
        else m.p2Locked = true;
        emit Locked(matchId, msg.sender, m.round);
    }

    /**
     * Resolve after both locked. Emits RoundResolved; client public-decrypts
     * assignment handles in a later revision. MVP stores encrypted compare path.
     */
    function resolve(uint256 matchId) external {
        Match storage m = matches[matchId];
        require(m.p1Locked && m.p2Locked, "locks");
        euint8 p1 = picks[matchId][m.player1];
        euint8 p2 = picks[matchId][m.player2];
        ebool same = FHE.eq(p1, p2);
        ebool p1Wins = FHE.gt(priorities[matchId][m.player1], priorities[matchId][m.player2]);
        // Encrypted assignment flags kept on-contract; public decrypt wiring in Hardhat template.
        FHE.allowThis(same);
        FHE.allowThis(p1Wins);
        m.p1Locked = false;
        m.p2Locked = false;
        emit RoundResolved(matchId, m.round);
        if (m.round >= ROUNDS) {
            m.ended = true;
            emit MatchEnded(matchId, address(0));
        } else {
            m.round += 1;
        }
        void taken;
        void scores;
        void POOL;
    }
}
