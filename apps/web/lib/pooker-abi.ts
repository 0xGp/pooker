import { parseAbi } from "viem";

/** Minimal ABI for Pooker.sol — confidential board E2E. */
export const POOKER_ABI = parseAbi([
  "function createMatch() returns (uint256)",
  "function createSoloMatch() returns (uint256)",
  "function joinMatch(uint256 matchId)",
  "function sealCell(uint256 matchId, uint8 cell, bytes32 value, bytes inputProof)",
  "function sealCells(uint256 matchId, uint8[] cells, bytes32[] values, bytes inputProof)",
  "function markBoardSealed(uint256 matchId)",
  "function openVision(uint256 matchId, uint8 cell)",
  "function openVisionBatch(uint256 matchId, uint8[] cells)",
  "function peekBattleLine(uint256 matchId)",
  "function peekMoveTrail(uint256 matchId, uint8[] cells) payable",
  "function PEEK_FEE() view returns (uint256)",
  "function applyMove(uint256 matchId, uint8 fromCell, uint8 toCell, uint8 captureCell, bytes32 encFrom, bytes32 encTo, bytes32 encCapture, bytes inputProof)",
  "function isOccupied(uint256 matchId, uint8 cell) returns (bytes32)",
  "function getCell(uint256 matchId, uint8 cell) view returns (bytes32)",
  "function finish(uint256 matchId, address winner)",
  "function matches(uint256 matchId) view returns (address p1, address p2, address turn, bool sealedBoard, bool finished, address winner)",
  "function nextMatchId() view returns (uint256)",
  "event MatchCreated(uint256 indexed matchId, address p1)",
  "event Joined(uint256 indexed matchId, address p2)",
  "event BoardSealed(uint256 indexed matchId)",
  "event VisionOpened(uint256 indexed matchId, address viewer, uint8 cell)",
  "event Peeked(uint256 indexed matchId, address viewer)",
  "event Moved(uint256 indexed matchId, address player, uint8 from, uint8 to, uint8 capture)",
  "event Finished(uint256 indexed matchId, address winner)",
]);

export const NO_CAPTURE = 255;
