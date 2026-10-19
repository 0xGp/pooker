import { Sfc32 } from "../prng";
import { CLUE_MAX, CLUE_MIN } from "./rules";

const ALL = 0x3fe;
const BASE: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 4, 5, 6, 7, 8, 9, 1, 2, 3, 7, 8, 9, 1, 2, 3, 4, 5, 6, 2, 3, 4, 5, 6, 7, 8, 9, 1, 5, 6, 7, 8,
  9, 1, 2, 3, 4, 8, 9, 1, 2, 3, 4, 5, 6, 7, 3, 4, 5, 6, 7, 8, 9, 1, 2, 6, 7, 8, 9, 1, 2, 3, 4, 5, 9, 1, 2, 3, 4, 5, 6, 7, 8,
];

function units(): readonly (readonly number[])[] {
  const out: number[][] = [];
  for (let r = 0; r < 9; r++) {
    const row: number[] = [];
    for (let c = 0; c < 9; c++) row.push(r * 9 + c);
    out.push(row);
  }
  for (let c = 0; c < 9; c++) {
    const col: number[] = [];
    for (let r = 0; r < 9; r++) col.push(r * 9 + c);
    out.push(col);
  }
  for (let b = 0; b < 9; b++) {
    const box: number[] = [];
    const br = ((b / 3) | 0) * 3;
    const bc = (b % 3) * 3;
    for (let k = 0; k < 9; k++) box.push((br + ((k / 3) | 0)) * 9 + bc + (k % 3));
    out.push(box);
  }
  return out;
}

const UNITS = units();
const BOXES = UNITS.slice(18);

function bitCount(n: number): number {
  let count = 0;
  let x = n;
  while (x) {
    count++;
    x &= x - 1;
  }
  return count;
}

function lowestBit(mask: number): number {
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) return d;
  return 0;
}

function lowestIndex(mask: number): number {
  for (let i = 0; i < 9; i++) if (mask & (1 << i)) return i;
  return -1;
}

function shuffle(items: readonly number[], rng: Sfc32): number[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    const swap = out[i]!;
    out[i] = out[j]!;
    out[j] = swap;
  }
  return out;
}

function sameGrid(a: ArrayLike<number>, b: ArrayLike<number>): boolean {
  for (let i = 0; i < 81; i++) if (a[i] !== b[i]) return false;
  return true;
}

export interface SudokuPuzzle {
  readonly givens: Uint8Array;
  readonly solution: Uint8Array;
  readonly clues: number;
}

function fillCandidates(grid: Uint8Array, cand: Uint16Array): boolean {
  for (let i = 0; i < 81; i++) {
    const digit = grid[i]!;
    if (digit !== 0) {
      cand[i] = 1 << digit;
      continue;
    }
    let mask = ALL;
    const row = (i / 9) | 0;
    const col = i % 9;
    for (let k = 0; k < 9; k++) {
      const rowDigit = grid[row * 9 + k]!;
      const colDigit = grid[k * 9 + col]!;
      if (rowDigit) mask &= ~(1 << rowDigit);
      if (colDigit) mask &= ~(1 << colDigit);
    }
    const br = ((row / 3) | 0) * 3;
    const bc = ((col / 3) | 0) * 3;
    for (let r = br; r < br + 3; r++) {
      for (let c = bc; c < bc + 3; c++) {
        const boxDigit = grid[r * 9 + c]!;
        if (boxDigit) mask &= ~(1 << boxDigit);
      }
    }
    if (mask === 0) return false;
    cand[i] = mask;
  }
  for (let u = 0; u < UNITS.length; u++) {
    const seen = new Uint8Array(10);
    const unit = UNITS[u]!;
    for (let k = 0; k < 9; k++) {
      const digit = grid[unit[k]!]!;
      if (digit === 0) continue;
      if (seen[digit]) return false;
      seen[digit] = 1;
    }
  }
  return true;
}

/**
 * Fills the grid using naked singles, hidden singles, naked pairs, hidden pairs,
 * and pointing. Returns null when those techniques get stuck (the puzzle would
 * need a guess) or when a step contradicts itself.
 */
export function techniquesComplete(givens: Uint8Array): Uint8Array | null {
  const grid = new Uint8Array(givens);
  const cand = new Uint16Array(81);
  if (!fillCandidates(grid, cand)) return null;

  for (;;) {
    let placed = false;
    for (let i = 0; i < 81; i++) {
      if (grid[i] !== 0 || bitCount(cand[i]!) !== 1) continue;
      grid[i] = lowestBit(cand[i]!);
      placed = true;
    }
    if (placed) {
      if (!fillCandidates(grid, cand)) return null;
      continue;
    }

    let hidden = false;
    for (let u = 0; u < UNITS.length && !hidden; u++) {
      const unit = UNITS[u]!;
      for (let d = 1; d <= 9 && !hidden; d++) {
        const bit = 1 << d;
        let found = -1;
        let count = 0;
        for (let k = 0; k < 9; k++) {
          const cell = unit[k]!;
          if (grid[cell] === d) {
            count = 0;
            break;
          }
          if (grid[cell] === 0 && cand[cell]! & bit) {
            count++;
            found = cell;
          }
        }
        if (count === 1 && found >= 0) {
          grid[found] = d;
          hidden = true;
        }
      }
    }
    if (hidden) {
      if (!fillCandidates(grid, cand)) return null;
      continue;
    }

    let eliminated = false;
    for (let u = 0; u < UNITS.length; u++) {
      const unit = UNITS[u]!;
      for (let a = 0; a < 9; a++) {
        const cellA = unit[a]!;
        if (grid[cellA] !== 0 || bitCount(cand[cellA]!) !== 2) continue;
        for (let b = a + 1; b < 9; b++) {
          const cellB = unit[b]!;
          if (cand[cellB] !== cand[cellA] || grid[cellB] !== 0) continue;
          const pair = cand[cellA]!;
          for (let k = 0; k < 9; k++) {
            if (k === a || k === b) continue;
            const cell = unit[k]!;
            if (grid[cell] !== 0) continue;
            const next = cand[cell]! & ~pair;
            if (next !== cand[cell]) {
              cand[cell] = next;
              eliminated = true;
              if (next === 0) return null;
            }
          }
        }
      }
    }

    for (let u = 0; u < UNITS.length; u++) {
      const unit = UNITS[u]!;
      const where = new Uint16Array(10);
      for (let d = 1; d <= 9; d++) {
        let mask = 0;
        for (let k = 0; k < 9; k++) {
          if (grid[unit[k]!] === 0 && cand[unit[k]!]! & (1 << d)) mask |= 1 << k;
        }
        where[d] = mask;
      }
      for (let a = 1; a <= 9; a++) {
        if (bitCount(where[a]!) !== 2) continue;
        for (let b = a + 1; b <= 9; b++) {
          if (where[a] !== where[b]) continue;
          const keep = (1 << a) | (1 << b);
          for (let k = 0; k < 9; k++) {
            if ((where[a]! & (1 << k)) === 0) continue;
            const cell = unit[k]!;
            const next = cand[cell]! & keep;
            if (next !== cand[cell]) {
              cand[cell] = next;
              eliminated = true;
              if (next === 0) return null;
            }
          }
        }
      }
    }

    for (let b = 0; b < BOXES.length; b++) {
      const box = BOXES[b]!;
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let rowMask = 0;
        let colMask = 0;
        let hits = 0;
        for (let k = 0; k < 9; k++) {
          const cell = box[k]!;
          if (grid[cell] === d) {
            hits = 0;
            break;
          }
          if (grid[cell] === 0 && cand[cell]! & bit) {
            hits++;
            rowMask |= 1 << ((cell / 9) | 0);
            colMask |= 1 << (cell % 9);
          }
        }
        if (hits < 2) continue;
        if (bitCount(rowMask) === 1) {
          const row = lowestIndex(rowMask);
          for (let c = 0; c < 9; c++) {
            const cell = row * 9 + c;
            if (box.indexOf(cell) >= 0 || grid[cell] !== 0) continue;
            const next = cand[cell]! & ~bit;
            if (next !== cand[cell]) {
              cand[cell] = next;
              eliminated = true;
              if (next === 0) return null;
            }
          }
        }
        if (bitCount(colMask) === 1) {
          const col = lowestIndex(colMask);
          for (let r = 0; r < 9; r++) {
            const cell = r * 9 + col;
            if (box.indexOf(cell) >= 0 || grid[cell] !== 0) continue;
            const next = cand[cell]! & ~bit;
            if (next !== cand[cell]) {
              cand[cell] = next;
              eliminated = true;
              if (next === 0) return null;
            }
          }
        }
      }
    }

    if (!eliminated) break;
  }

  for (let i = 0; i < 81; i++) if (grid[i] === 0) return null;
  return grid;
}

function solutionFrom(rng: Sfc32): Uint8Array {
  const digit = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
  const bands = shuffle([0, 1, 2], rng);
  const stacks = shuffle([0, 1, 2], rng);
  const rowInBand = [shuffle([0, 1, 2], rng), shuffle([0, 1, 2], rng), shuffle([0, 1, 2], rng)];
  const colInStack = [shuffle([0, 1, 2], rng), shuffle([0, 1, 2], rng), shuffle([0, 1, 2], rng)];
  const rowMap: number[] = [];
  const colMap: number[] = [];
  for (let band = 0; band < 3; band++) {
    for (let r = 0; r < 3; r++) rowMap.push(bands[band]! * 3 + rowInBand[band]![r]!);
  }
  for (let stack = 0; stack < 3; stack++) {
    for (let c = 0; c < 3; c++) colMap.push(stacks[stack]! * 3 + colInStack[stack]![c]!);
  }
  const out = new Uint8Array(81);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const source = BASE[rowMap[r]! * 9 + colMap[c]!]!;
      out[r * 9 + c] = digit[source - 1]!;
    }
  }
  return out;
}

/** Counts solutions up to `limit`, with forward checking. Used to prove a puzzle is unique. */
export function countSolutions(givens: Uint8Array, limit = 2): number {
  const grid = new Uint8Array(givens);
  const cand = new Uint16Array(81);
  if (!fillCandidates(grid, cand)) return 0;
  let count = 0;

  const search = (): void => {
    if (count >= limit) return;
    let best = -1;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (grid[i] !== 0) continue;
      const n = bitCount(cand[i]!);
      if (n === 0) return;
      if (n < bestN) {
        best = i;
        bestN = n;
      }
    }
    if (best < 0) {
      count++;
      return;
    }
    const mask = cand[best]!;
    for (let d = 1; d <= 9; d++) {
      if ((mask & (1 << d)) === 0) continue;
      const snapshot = cand.slice();
      grid[best] = d;
      let ok = true;
      const row = (best / 9) | 0;
      const col = best % 9;
      const bit = 1 << d;
      for (let k = 0; k < 9 && ok; k++) {
        const peers = [row * 9 + k, k * 9 + col];
        for (let p = 0; p < peers.length; p++) {
          const cell = peers[p]!;
          if (cell === best || grid[cell] !== 0) continue;
          cand[cell] = cand[cell]! & ~bit;
          if (cand[cell] === 0) ok = false;
        }
      }
      const br = ((row / 3) | 0) * 3;
      const bc = ((col / 3) | 0) * 3;
      for (let r = br; r < br + 3 && ok; r++) {
        for (let c = bc; c < bc + 3; c++) {
          const cell = r * 9 + c;
          if (cell === best || grid[cell] !== 0) continue;
          cand[cell] = cand[cell]! & ~bit;
          if (cand[cell] === 0) ok = false;
        }
      }
      if (ok) search();
      grid[best] = 0;
      for (let i = 0; i < 81; i++) cand[i] = snapshot[i]!;
      if (count >= limit) return;
    }
  };

  search();
  return count;
}

export function generatePuzzle(seed: Uint8Array): SudokuPuzzle {
  const rng = Sfc32.fromSeed(seed);
  const solution = solutionFrom(rng);
  const grid = new Uint8Array(solution);
  const target = CLUE_MIN + rng.nextInt(CLUE_MAX - CLUE_MIN + 1);
  const order = shuffle(
    Array.from({ length: 81 }, (_, i) => i),
    rng,
  );
  let clues = 81;
  for (let n = 0; n < order.length && clues > target; n++) {
    const cell = order[n]!;
    const saved = grid[cell]!;
    grid[cell] = 0;
    const solved = techniquesComplete(grid);
    if (solved && sameGrid(solved, solution)) {
      clues--;
    } else {
      grid[cell] = saved;
    }
  }
  return { givens: grid, solution, clues };
}
