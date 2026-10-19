/** Piece ids are stored on the board as id + 1 (0 means empty). */
export const Piece = { I: 0, J: 1, L: 2, O: 3, S: 4, T: 5, Z: 6 } as const;
export type Piece = (typeof Piece)[keyof typeof Piece];

export const PIECE_NAMES = ["I", "J", "L", "O", "S", "T", "Z"] as const;
export const ALL_PIECES: readonly Piece[] = [0, 1, 2, 3, 4, 5, 6];

/** Rotation states: 0 = spawn, 1 = R (clockwise), 2 = 180, 3 = L (counter-clockwise). */
export type Rotation = 0 | 1 | 2 | 3;

/** Cells as flat [x0, y0, x1, y1, ...] offsets inside the bounding box, y pointing down. */
export type Cells = readonly number[];

interface PieceDef {
  readonly size: number;
  readonly spawn: Cells;
  readonly spawnX: number;
  readonly spawnY: number;
}

const DEFS: readonly PieceDef[] = [
  { size: 4, spawn: [0, 1, 1, 1, 2, 1, 3, 1], spawnX: 3, spawnY: 1 },
  { size: 3, spawn: [0, 0, 0, 1, 1, 1, 2, 1], spawnX: 3, spawnY: 1 },
  { size: 3, spawn: [2, 0, 0, 1, 1, 1, 2, 1], spawnX: 3, spawnY: 1 },
  { size: 2, spawn: [0, 0, 1, 0, 0, 1, 1, 1], spawnX: 4, spawnY: 1 },
  { size: 3, spawn: [1, 0, 2, 0, 0, 1, 1, 1], spawnX: 3, spawnY: 1 },
  { size: 3, spawn: [1, 0, 0, 1, 1, 1, 2, 1], spawnX: 3, spawnY: 1 },
  { size: 3, spawn: [0, 0, 1, 0, 1, 1, 2, 1], spawnX: 3, spawnY: 1 },
];

/** Pure SRS rotation inside the n x n box: (x, y) -> (n - 1 - y, x). */
function rotateCw(cells: Cells, size: number): Cells {
  const out: number[] = [];
  for (let i = 0; i < cells.length; i += 2) out.push(size - 1 - cells[i + 1]!, cells[i]!);
  return out;
}

const SHAPES: readonly (readonly Cells[])[] = DEFS.map((def) => {
  const states: Cells[] = [def.spawn];
  for (let r = 1; r < 4; r++) states.push(rotateCw(states[r - 1]!, def.size));
  return states;
});

export function pieceCells(piece: Piece, rotation: Rotation): Cells {
  return SHAPES[piece]![rotation]!;
}

export function spawnPosition(piece: Piece): { x: number; y: number } {
  const def = DEFS[piece]!;
  return { x: def.spawnX, y: def.spawnY };
}

/**
 * SRS guideline wall kicks (TetrisWiki "Super Rotation System"), written with
 * y pointing UP as in the source tables. Callers must negate dy.
 * Index: from * 2 + (clockwise ? 0 : 1).
 */
const KICKS_JLSTZ: readonly Cells[] = [
  [0, 0, -1, 0, -1, 1, 0, -2, -1, -2], // 0 -> R
  [0, 0, 1, 0, 1, 1, 0, -2, 1, -2], // 0 -> L
  [0, 0, 1, 0, 1, -1, 0, 2, 1, 2], // R -> 2
  [0, 0, 1, 0, 1, -1, 0, 2, 1, 2], // R -> 0
  [0, 0, 1, 0, 1, 1, 0, -2, 1, -2], // 2 -> L
  [0, 0, -1, 0, -1, 1, 0, -2, -1, -2], // 2 -> R
  [0, 0, -1, 0, -1, -1, 0, 2, -1, 2], // L -> 0
  [0, 0, -1, 0, -1, -1, 0, 2, -1, 2], // L -> 2
];

const KICKS_I: readonly Cells[] = [
  [0, 0, -2, 0, 1, 0, -2, -1, 1, 2], // 0 -> R
  [0, 0, -1, 0, 2, 0, -1, 2, 2, -1], // 0 -> L
  [0, 0, -1, 0, 2, 0, -1, 2, 2, -1], // R -> 2
  [0, 0, 2, 0, -1, 0, 2, 1, -1, -2], // R -> 0
  [0, 0, 2, 0, -1, 0, 2, 1, -1, -2], // 2 -> L
  [0, 0, 1, 0, -2, 0, 1, -2, -2, 1], // 2 -> R
  [0, 0, 1, 0, -2, 0, 1, -2, -2, 1], // L -> 0
  [0, 0, -2, 0, 1, 0, -2, -1, 1, 2], // L -> 2
];

const NO_KICKS: Cells = [0, 0];

export function kickTests(piece: Piece, from: Rotation, clockwise: boolean): Cells {
  if (piece === Piece.O) return NO_KICKS;
  const table = piece === Piece.I ? KICKS_I : KICKS_JLSTZ;
  return table[from * 2 + (clockwise ? 0 : 1)]!;
}
