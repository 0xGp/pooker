import { Fnv1a32 } from "../hash";
import { generatePuzzle } from "./puzzle";
import { MAX_TICKS, scoreOf } from "./rules";

export type EndReason = "solved" | "time";

/** A placement: [tick, cell 0..80, digit 1..9 or 0 to clear]. */
export type Placement = readonly [tick: number, cell: number, digit: number];

export class SudokuGame {
  readonly givens: Uint8Array;
  readonly solution: Uint8Array;
  readonly grid: Uint8Array;
  readonly clues: number;

  private _tick = 0;
  private _mistakes = 0;
  private _over: EndReason | null = null;

  constructor(seed: Uint8Array) {
    const puzzle = generatePuzzle(seed);
    this.givens = puzzle.givens;
    this.solution = puzzle.solution;
    this.grid = new Uint8Array(puzzle.givens);
    this.clues = puzzle.clues;
  }

  get tick(): number {
    return this._tick;
  }

  get mistakes(): number {
    return this._mistakes;
  }

  get over(): EndReason | null {
    return this._over;
  }

  get solved(): boolean {
    return this._over === "solved";
  }

  get score(): number {
    return scoreOf(this._tick, this._mistakes, this.solved);
  }

  /** Advances one tick. Placements are applied by the caller at the current tick, before this. */
  advance(): void {
    if (this._over) return;
    this._tick++;
    if (this._tick >= MAX_TICKS) this._over = "time";
  }

  place(cell: number, digit: number): void {
    if (this._over) return;
    if (cell < 0 || cell > 80 || digit < 0 || digit > 9) throw new Error("placement out of range");
    if (this.givens[cell] !== 0) throw new Error("cannot change a given");
    if (this.grid[cell] === digit) return;
    this.grid[cell] = digit;
    if (digit !== 0 && digit !== this.solution[cell]) this._mistakes++;
    if (this.isFilledCorrectly()) this._over = "solved";
  }

  hash(): string {
    const h = new Fnv1a32();
    h.word(this._tick).word(this._mistakes).word(this._over === null ? 0 : this._over === "solved" ? 1 : 2);
    for (let i = 0; i < 81; i++) h.word(this.grid[i]!);
    return h.digest();
  }

  private isFilledCorrectly(): boolean {
    for (let i = 0; i < 81; i++) if (this.grid[i] !== this.solution[i]) return false;
    return true;
  }
}
