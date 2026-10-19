import { Sfc32 } from "../prng";
import { parseSeedHex, seedFromLabel, type SeedHex } from "../seed";
import { Key, TetrisGame, type ActivePiece } from "../tetris/game";
import { pieceCells, type Piece, type Rotation } from "../tetris/pieces";
import { TetrisInputRecorder, type TetrisRunLog } from "../tetris/replay";
import { BOARD_HEIGHT, BOARD_WIDTH } from "../tetris/rules";

interface Plan {
  readonly rotation: Rotation;
  readonly x: number;
}

/** Integer weights (x100) of the classic lines/height/holes/bumpiness heuristic. */
const W_LINES = 76;
const W_HEIGHT = -51;
const W_HOLES = -36;
const W_BUMP = -18;

function evaluate(board: Uint8Array, piece: Piece, rotation: Rotation, px: number, startY: number): number | null {
  const cells = pieceCells(piece, rotation);
  const fits = (y: number): boolean => {
    for (let i = 0; i < cells.length; i += 2) {
      const x = px + cells[i]!;
      const cy = y + cells[i + 1]!;
      if (x < 0 || x >= BOARD_WIDTH || cy < 0 || cy >= BOARD_HEIGHT || board[cy * BOARD_WIDTH + x] !== 0) return false;
    }
    return true;
  };
  if (!fits(startY)) return null;
  let y = startY;
  while (fits(y + 1)) y++;

  const b = board.slice();
  for (let i = 0; i < cells.length; i += 2) b[(y + cells[i + 1]!) * BOARD_WIDTH + px + cells[i]!] = piece + 1;

  let lines = 0;
  for (let row = 0; row < BOARD_HEIGHT; row++) {
    let full = true;
    for (let x = 0; x < BOARD_WIDTH; x++) if (b[row * BOARD_WIDTH + x] === 0) full = false;
    if (full) lines++;
  }

  let aggHeight = 0;
  let holes = 0;
  let bump = 0;
  let prevHeight = -1;
  for (let x = 0; x < BOARD_WIDTH; x++) {
    let height = 0;
    let seenBlock = false;
    for (let row = 0; row < BOARD_HEIGHT; row++) {
      const filled = b[row * BOARD_WIDTH + x] !== 0;
      if (filled && !seenBlock) {
        seenBlock = true;
        height = BOARD_HEIGHT - row;
      } else if (!filled && seenBlock) holes++;
    }
    aggHeight += height;
    if (prevHeight >= 0) bump += Math.abs(height - prevHeight);
    prevHeight = height;
  }
  return W_LINES * lines + W_HEIGHT * aggHeight + W_HOLES * holes + W_BUMP * bump;
}

function choosePlan(game: TetrisGame, piece: ActivePiece): Plan {
  let best: Plan = { rotation: 0, x: piece.x };
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let r = 0; r < 4; r++) {
    for (let x = -3; x < BOARD_WIDTH; x++) {
      const score = evaluate(game.board, piece.type, r as Rotation, x, piece.y);
      if (score !== null && score > bestScore) {
        bestScore = score;
        best = { rotation: r as Rotation, x };
      }
    }
  }
  return best;
}

/**
 * A greedy placement bot: picks the best column and rotation by heuristic, then
 * walks there with discrete taps and drops. Uses hold and soft drop sometimes,
 * and waits random short delays so input timing varies. Test support only.
 */
export function generatePlannerTetrisLog(seed: SeedHex, script: string): TetrisRunLog {
  const game = new TetrisGame(parseSeedHex(seed));
  const rng = Sfc32.fromSeed(parseSeedHex(seedFromLabel(script)));
  const recorder = new TetrisInputRecorder();

  let lastSpawn = -1;
  let plan: Plan | null = null;
  let softDropping = false;
  let tapped: Key | null = null;
  let wait = 0;
  let stuck = 0;
  let lastX = -99;
  let lastRot = -1;

  while (!game.over) {
    const piece = game.active;
    if (game.spawnCount !== lastSpawn) {
      lastSpawn = game.spawnCount;
      if (softDropping) {
        recorder.set(Key.SoftDrop, false);
        softDropping = false;
      }
      if (game.canHold && rng.nextInt(100) < 8) {
        plan = null;
        recorder.set(Key.Hold, true);
        tapped = Key.Hold;
      } else {
        plan = choosePlan(game, piece);
      }
      stuck = 0;
      wait = rng.nextInt(4);
    }

    if (tapped !== null) {
      recorder.set(tapped, false);
      tapped = null;
    } else if (wait > 0) {
      wait--;
    } else if (plan && !softDropping) {
      if (piece.x === lastX && piece.rotation === lastRot) stuck++;
      lastX = piece.x;
      lastRot = piece.rotation;
      let key: Key;
      if (stuck > 6) key = Key.HardDrop;
      else if (piece.rotation !== plan.rotation) key = Key.RotateCw;
      else if (piece.x < plan.x) key = Key.Right;
      else if (piece.x > plan.x) key = Key.Left;
      else key = rng.nextInt(100) < 15 ? Key.SoftDrop : Key.HardDrop;

      recorder.set(key, true);
      if (key === Key.SoftDrop) softDropping = true;
      else tapped = key;
      wait = rng.nextInt(3);
    }

    game.step(recorder.take(game.tick));
  }
  return recorder.toLog();
}
