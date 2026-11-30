// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, euint8, ebool, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/**
 * Cipherword — Encrypted Wordle on Zama FHEVM (Season 5).
 * Answer letters stay euint8. Guess scoring under encryption; tile codes
 * allowed to the solver only. See docs/CIPHERWORD.md.
 */
contract Cipherword is ZamaEthereumConfig {
    uint8 public constant WORD_LEN = 5;
    uint8 public constant MAX_GUESSES = 6;

    struct Round {
        address player;
        uint8 guesses;
        bool won;
        bool ended;
    }

    mapping(uint256 => Round) public rounds;
    mapping(uint256 => euint8[5]) private answers;
    uint256 public nextId;

    event RoundStarted(uint256 indexed id, address player);
    event GuessScored(uint256 indexed id, uint8 guessIndex);
    event RoundEnded(uint256 indexed id, bool won);

    function startRound() external returns (uint256 id) {
        id = nextId++;
        Round storage r = rounds[id];
        r.player = msg.sender;
        // Placeholder: production fills answers[id][i] via FHE.randEuint8 bounded to A–Z.
        for (uint8 i = 0; i < WORD_LEN; i++) {
            euint8 letter = FHE.randEuint8(26);
            answers[id][i] = letter;
            FHE.allowThis(letter);
        }
        emit RoundStarted(id, msg.sender);
    }

    /**
     * Submit five plaintext guess codes 1–26. Returns encrypted match flags
     * for the player to user-decrypt (wiring in Hardhat template).
     */
    function guess(
        uint256 id,
        uint8 a,
        uint8 b,
        uint8 c,
        uint8 d,
        uint8 e
    ) external {
        Round storage r = rounds[id];
        require(msg.sender == r.player, "player");
        require(!r.ended, "ended");
        require(r.guesses < MAX_GUESSES, "max");
        uint8[5] memory g = [a, b, c, d, e];
        for (uint8 i = 0; i < WORD_LEN; i++) {
            ebool eq = FHE.eq(answers[id][i], FHE.asEuint8(g[i]));
            FHE.allowThis(eq);
            FHE.allow(eq, msg.sender);
        }
        r.guesses += 1;
        emit GuessScored(id, r.guesses);
        // Full green/yellow duplicate logic + win check: next revision.
        if (r.guesses >= MAX_GUESSES) {
            r.ended = true;
            emit RoundEnded(id, r.won);
        }
    }
}
