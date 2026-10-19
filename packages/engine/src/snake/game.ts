import { Fnv1a32 } from "../hash";
import { Sfc32 } from "../prng";
import { APPLE_POINTS, CELLS, COLS, levelFor, MAX_TICKS, moveTicksFor, ROWS, START_LENGTH, TURN_QUEUE } from "./rules";

export const Dir = { Up: 0, Right: 1, Down: 2, Left: 3 } as const;
export type Dir = (typeof Dir)[keyof typeof Dir];
export const DIR_COUNT = 4;

export type InputEvent = readonly [tick: number, dir: Dir];
/** "crash" is running into your own body, "full" is a snake that fills the board. */
export type EndReason = "crash" | "time" | "full";

const DX: readonly number[] = [0, 1, 0, -1];
const DY: readonly number[] = [-1, 0, 1, 0];

function isReverse(a: Dir, b: Dir): boolean {
  return (a + 2) % 4 === b;
}

/**
 * Snake on a wrapping grid. The body is a ring buffer of cell indices, head first.
 * Apples are placed by the seeded PRNG on a uniformly chosen empty cell.
 */
export class SnakeGame {
  private readonly rng: Sfc32;
  private readonly ring = new Int16Array(CELLS);
  private readonly occupied = new Uint8Array(CELLS);
  private readonly queue: Dir[] = [];

  private headAt = CELLS - 1;
  private _length = 0;
  private _dir: Dir = Dir.Right;
  private _apple = -1;
  private _apples = 0;
  private _score = 0;
  private _tick = 0;
  private sinceMove = 0;
  private _over: EndReason | null = null;

  constructor(seed: Uint8Array) {
    this.rng = Sfc32.fromSeed(seed);
    const row = ROWS >> 1;
    const headCol = (COLS >> 1) + 1;
    for (let i = START_LENGTH - 1; i >= 0; i--) this.pushHead(row * COLS + headCol - i);
    this.placeApple();
  }

  get tick(): number {
    return this._tick;
  }

  get ticksRemaining(): number {
    return MAX_TICKS - this._tick;
  }

  get score(): number {
    return this._score;
  }

  get length(): number {
    return this._length;
  }

  get apples(): number {
    return this._apples;
  }

  get level(): number {
    return levelFor(this._apples);
  }

  get dir(): Dir {
    return this._dir;
  }

  /** Cell index of the apple, or -1 when the board is full. */
  get apple(): number {
    return this._apple;
  }

  get over(): EndReason | null {
    return this._over;
  }

  /** Body cells from head to tail. */
  body(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this._length; i++) out.push(this.ring[(this.headAt - i + CELLS) % CELLS]!);
    return out;
  }

  step(events: readonly InputEvent[]): void {
    if (this._over) throw new Error("game is over");
    for (let i = 0; i < events.length; i++) {
      const event = events[i]!;
      if (event[0] !== this._tick) throw new Error("event tick does not match current tick");
      if (this.queue.length < TURN_QUEUE) this.queue.push(event[1]);
    }

    this.sinceMove++;
    if (this.sinceMove >= moveTicksFor(this.level)) {
      this.sinceMove = 0;
      this.move();
    }

    this._tick++;
    if (!this._over && this._tick >= MAX_TICKS) this._over = "time";
  }

  hash(): string {
    const h = new Fnv1a32();
    h.word(this._tick).word(this._length).word(this._dir).word(this._apple).word(this._apples).word(this._score);
    h.word(this.sinceMove).word(this.queue.length);
    for (let i = 0; i < this.queue.length; i++) h.word(this.queue[i]!);
    for (const cell of this.body()) h.word(cell);
    h.word(this._over === null ? 0 : this._over === "crash" ? 1 : this._over === "time" ? 2 : 3);
    return h.digest();
  }

  /** Takes the next queued turn that is neither the current heading nor straight back. */
  private nextDir(): Dir {
    while (this.queue.length > 0) {
      const d = this.queue.shift()!;
      if (d !== this._dir && !isReverse(d, this._dir)) return d;
    }
    return this._dir;
  }

  private move(): void {
    this._dir = this.nextDir();
    const head = this.ring[this.headAt]!;
    const col = (head % COLS + DX[this._dir]! + COLS) % COLS;
    const row = (((head / COLS) | 0) + DY[this._dir]! + ROWS) % ROWS;
    const next = row * COLS + col;
    const eating = next === this._apple;
    const tail = this.ring[(this.headAt - this._length + 1 + CELLS) % CELLS]!;

    // The tail moves out of the way this same step, so following your own tail is safe.
    if (this.occupied[next] && (eating || next !== tail)) {
      this._over = "crash";
      return;
    }
    if (!eating) {
      this.occupied[tail] = 0;
      this._length--;
    }
    this.pushHead(next);
    if (eating) {
      this._score += APPLE_POINTS * this.level;
      this._apples++;
      this.placeApple();
    }
  }

  private pushHead(cell: number): void {
    this.headAt = (this.headAt + 1) % CELLS;
    this.ring[this.headAt] = cell;
    this.occupied[cell] = 1;
    this._length++;
  }

  private placeApple(): void {
    const free = CELLS - this._length;
    if (free === 0) {
      this._apple = -1;
      this._over = "full";
      return;
    }
    let k = this.rng.nextInt(free);
    for (let cell = 0; cell < CELLS; cell++) {
      if (this.occupied[cell]) continue;
      if (k === 0) {
        this._apple = cell;
        return;
      }
      k--;
    }
  }
}
