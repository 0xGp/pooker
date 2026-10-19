import { Fnv1a32 } from "../hash";
import { Sfc32 } from "../prng";
import { SevenBag } from "./bag";
import { kickTests, pieceCells, spawnPosition, type Piece, type Rotation } from "./pieces";
import {
  ARR_TICKS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  DAS_TICKS,
  HARD_DROP_POINTS,
  HIDDEN_ROWS,
  LINES_PER_LEVEL,
  LOCK_DELAY_TICKS,
  MAX_LOCK_RESETS,
  PREVIEW_COUNT,
  RUN_TICKS,
  SOFT_DROP_POINTS,
  SOFT_DROP_TICKS,
  gravityTicks,
} from "./rules";
import { lineClearAward } from "./scoring";

export const Key = { Left: 0, Right: 1, SoftDrop: 2, HardDrop: 3, RotateCw: 4, RotateCcw: 5, Hold: 6 } as const;
export type Key = (typeof Key)[keyof typeof Key];
export const KEY_COUNT = 7;

/** A key transition applied at the start of `tick`: [tick, key, 1 = down | 0 = up]. */
export type InputEvent = readonly [tick: number, key: Key, down: 0 | 1];

export type EndReason = "time" | "block-out" | "lock-out";

export interface ActivePiece {
  readonly type: Piece;
  readonly rotation: Rotation;
  readonly x: number;
  readonly y: number;
}

/** Sound and UI cues produced by the last tick. Purely informational. */
export interface TickCues {
  moved: boolean;
  rotated: boolean;
  locked: boolean;
  held: boolean;
  linesCleared: number;
}

export class TetrisGame {
  /** Row-major, BOARD_HEIGHT x BOARD_WIDTH, 0 = empty, otherwise piece id + 1. */
  readonly board = new Uint8Array(BOARD_WIDTH * BOARD_HEIGHT);

  private readonly bag: SevenBag;
  private piece: ActivePiece;

  private _tick = 0;
  private _score = 0;
  private _lines = 0;
  private _level = 1;
  private _pieces = 0;
  private _spawns = 0;
  private combo = -1;
  private backToBack = false;
  private hold: Piece | null = null;
  private holdUsed = false;
  private _over: EndReason | null = null;

  private readonly keysDown = new Uint8Array(KEY_COUNT);
  private shiftDir: -1 | 0 | 1 = 0;
  private dasTimer = 0;
  private dropTimer = 0;
  private lockTimer = 0;
  private lockResets = 0;
  private lowestY = 0;

  readonly cues: TickCues = { moved: false, rotated: false, locked: false, held: false, linesCleared: 0 };

  constructor(seed: Uint8Array) {
    this.bag = new SevenBag(Sfc32.fromSeed(seed), PREVIEW_COUNT);
    this.piece = this.spawn(this.bag.next());
  }

  get tick(): number {
    return this._tick;
  }
  get score(): number {
    return this._score;
  }
  get lines(): number {
    return this._lines;
  }
  get level(): number {
    return this._level;
  }
  get piecesPlaced(): number {
    return this._pieces;
  }
  /** Increments every time a new active piece appears (after a lock or a hold). */
  get spawnCount(): number {
    return this._spawns;
  }
  get over(): EndReason | null {
    return this._over;
  }
  get active(): ActivePiece {
    return this.piece;
  }
  get held(): Piece | null {
    return this.hold;
  }
  get canHold(): boolean {
    return !this.holdUsed;
  }
  get preview(): readonly Piece[] {
    return this.bag.peek(PREVIEW_COUNT);
  }
  get ticksRemaining(): number {
    return RUN_TICKS - this._tick;
  }

  /** Row the active piece would land on with a hard drop. */
  ghostY(): number {
    let y = this.piece.y;
    while (!this.collides(this.piece.type, this.piece.rotation, this.piece.x, y + 1)) y++;
    return y;
  }

  /** Advances exactly one simulation tick, applying `events` (all stamped with the current tick) first. */
  step(events: readonly InputEvent[]): void {
    if (this._over) throw new Error("game is over");
    this.cues.moved = this.cues.rotated = this.cues.locked = this.cues.held = false;
    this.cues.linesCleared = 0;

    for (const event of events) {
      if (event[0] !== this._tick) throw new Error("event tick does not match current tick");
      this.applyEvent(event[1], event[2] === 1);
      if (this._over) return this.finishTick();
    }

    this.autoShift();
    this.applyDrop();
    if (!this._over && this.isGrounded() && (this.lockTimer >= LOCK_DELAY_TICKS || this.lockResets >= MAX_LOCK_RESETS)) {
      this.lock();
    } else if (!this._over && this.isGrounded()) {
      this.lockTimer++;
    }
    this.finishTick();
  }

  hash(): string {
    const h = new Fnv1a32();
    h.word(this._tick).word(this._score).word(this._lines).word(this._level).word(this._pieces);
    h.word(this.combo).word(this.backToBack ? 1 : 0).word(this.hold ?? -1).word(this.holdUsed ? 1 : 0);
    h.word(this.piece.type).word(this.piece.rotation).word(this.piece.x).word(this.piece.y);
    h.word(this.shiftDir).word(this.dasTimer).word(this.dropTimer).word(this.lockTimer).word(this.lockResets);
    h.word(this.lowestY).bytes(this.keysDown).bytes(this.board).bytes(this.bag.contents());
    for (const w of this.bag.rngState()) h.word(w);
    h.word(this._over === null ? 0 : this._over === "time" ? 1 : this._over === "block-out" ? 2 : 3);
    return h.digest();
  }

  private finishTick(): void {
    this._tick++;
    if (!this._over && this._tick >= RUN_TICKS) this._over = "time";
  }

  private applyEvent(key: Key, down: boolean): void {
    this.keysDown[key] = down ? 1 : 0;
    switch (key) {
      case Key.Left:
      case Key.Right: {
        const dir = key === Key.Left ? -1 : 1;
        // dasTimer starts at -1 so it reads 0 after the press tick's autoShift,
        // making the first repeat land exactly DAS_TICKS after the press.
        if (down) {
          this.shiftDir = dir;
          this.dasTimer = -1;
          this.tryShift(dir);
        } else if (this.shiftDir === dir) {
          const other = key === Key.Left ? Key.Right : Key.Left;
          this.shiftDir = this.keysDown[other] ? (dir === -1 ? 1 : -1) : 0;
          this.dasTimer = -1;
        }
        return;
      }
      case Key.SoftDrop:
        if (down) this.dropTimer = Math.max(this.dropTimer, SOFT_DROP_TICKS - 1);
        return;
      case Key.HardDrop:
        if (down) this.hardDrop();
        return;
      case Key.RotateCw:
      case Key.RotateCcw:
        if (down) this.tryRotate(key === Key.RotateCw);
        return;
      case Key.Hold:
        if (down) this.doHold();
        return;
      default: {
        const exhaustive: never = key;
        throw new Error(`unknown key ${String(exhaustive)}`);
      }
    }
  }

  private autoShift(): void {
    if (this.shiftDir === 0) return;
    this.dasTimer++;
    if (this.dasTimer >= DAS_TICKS && (this.dasTimer - DAS_TICKS) % ARR_TICKS === 0) this.tryShift(this.shiftDir);
  }

  private applyDrop(): void {
    const soft = this.keysDown[Key.SoftDrop] === 1;
    const gravity = gravityTicks(this._level);
    const interval = soft ? Math.min(SOFT_DROP_TICKS, gravity) : gravity;
    this.dropTimer++;
    if (this.dropTimer < interval) return;
    this.dropTimer = 0;
    if (this.tryMove(0, 1) && soft) this._score += SOFT_DROP_POINTS;
  }

  private tryShift(dir: -1 | 1): void {
    if (this.tryMove(dir, 0)) this.cues.moved = true;
  }

  private tryMove(dx: number, dy: number): boolean {
    const p = this.piece;
    if (this.collides(p.type, p.rotation, p.x + dx, p.y + dy)) return false;
    const wasGrounded = dx !== 0 && this.isGrounded();
    this.piece = { ...p, x: p.x + dx, y: p.y + dy };
    if (dy > 0) this.onDescend();
    else this.onLockReset(wasGrounded);
    return true;
  }

  private tryRotate(clockwise: boolean): void {
    const p = this.piece;
    const to = ((p.rotation + (clockwise ? 1 : 3)) % 4) as Rotation;
    const kicks = kickTests(p.type, p.rotation, clockwise);
    const wasGrounded = this.isGrounded();
    for (let i = 0; i < kicks.length; i += 2) {
      const x = p.x + kicks[i]!;
      const y = p.y - kicks[i + 1]!;
      if (!this.collides(p.type, to, x, y)) {
        this.piece = { type: p.type, rotation: to, x, y };
        this.cues.rotated = true;
        if (y > this.lowestY) this.onDescend();
        else this.onLockReset(wasGrounded);
        return;
      }
    }
  }

  private onDescend(): void {
    if (this.piece.y > this.lowestY) {
      this.lowestY = this.piece.y;
      this.lockResets = 0;
    }
    this.lockTimer = 0;
  }

  private onLockReset(wasGrounded: boolean): void {
    if ((wasGrounded || this.isGrounded()) && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets++;
    }
  }

  private hardDrop(): void {
    const target = this.ghostY();
    this._score += (target - this.piece.y) * HARD_DROP_POINTS;
    this.piece = { ...this.piece, y: target };
    this.lock();
  }

  private doHold(): void {
    if (this.holdUsed) return;
    const current = this.piece.type;
    const next = this.hold ?? this.bag.next();
    this.hold = current;
    this.holdUsed = true;
    this.cues.held = true;
    this.piece = this.spawn(next);
  }

  private lock(): void {
    const p = this.piece;
    const cells = pieceCells(p.type, p.rotation);
    let allHidden = true;
    for (let i = 0; i < cells.length; i += 2) {
      const x = p.x + cells[i]!;
      const y = p.y + cells[i + 1]!;
      this.board[y * BOARD_WIDTH + x] = p.type + 1;
      if (y >= HIDDEN_ROWS) allHidden = false;
    }
    this._pieces++;
    this.cues.locked = true;
    if (allHidden) {
      this._over = "lock-out";
      return;
    }

    const cleared = this.clearLines();
    this.cues.linesCleared = cleared;
    const award = lineClearAward(cleared, this._level, { combo: this.combo, backToBack: this.backToBack });
    this.combo = award.combo;
    this.backToBack = award.backToBack;
    this._score += award.points;
    this._lines += cleared;
    this._level = 1 + Math.floor(this._lines / LINES_PER_LEVEL);
    this.holdUsed = false;
    this.piece = this.spawn(this.bag.next());
  }

  private clearLines(): number {
    let cleared = 0;
    for (let y = BOARD_HEIGHT - 1; y >= 0; y--) {
      let full = true;
      for (let x = 0; x < BOARD_WIDTH; x++) {
        if (this.board[y * BOARD_WIDTH + x] === 0) {
          full = false;
          break;
        }
      }
      if (!full) continue;
      cleared++;
      this.board.copyWithin(BOARD_WIDTH, 0, y * BOARD_WIDTH);
      this.board.fill(0, 0, BOARD_WIDTH);
      y++;
    }
    return cleared;
  }

  private spawn(type: Piece): ActivePiece {
    const { x, y } = spawnPosition(type);
    const piece: ActivePiece = { type, rotation: 0, x, y };
    this._spawns++;
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lowestY = y;
    if (this.collides(type, 0, x, y)) this._over = "block-out";
    return piece;
  }

  private isGrounded(): boolean {
    const p = this.piece;
    return this.collides(p.type, p.rotation, p.x, p.y + 1);
  }

  private collides(type: Piece, rotation: Rotation, px: number, py: number): boolean {
    const cells = pieceCells(type, rotation);
    for (let i = 0; i < cells.length; i += 2) {
      const x = px + cells[i]!;
      const y = py + cells[i + 1]!;
      if (x < 0 || x >= BOARD_WIDTH || y < 0 || y >= BOARD_HEIGHT) return true;
      if (this.board[y * BOARD_WIDTH + x] !== 0) return true;
    }
    return false;
  }
}
