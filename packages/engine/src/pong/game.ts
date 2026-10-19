import { Fnv1a32 } from "../hash";
import { Sfc32 } from "../prng";
import {
  AI_REACTION_TICKS,
  AI_SPEED,
  AI_X,
  BALL,
  BOUNCE,
  bounceBucket,
  clampPaddle,
  FIELD_H,
  FIELD_W,
  PADDLE_H,
  PADDLE_W,
  PLAYER_SPEED,
  PLAYER_X,
  RUN_TICKS,
  SERVE_VX,
  SERVE_VY,
  SUB,
} from "./rules";

export const Key = { Up: 0, Down: 1 } as const;
export type Key = (typeof Key)[keyof typeof Key];
export const KEY_COUNT = 2;

export type InputEvent = readonly [tick: number, key: Key, down: 0 | 1];
export type EndReason = "time";

function overlaps(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

/**
 * Paddle Duel: the player on the left, a delayed computer paddle on the right.
 * The computer aims with a seeded error and cannot keep up with a steep ball.
 */
export class PongGame {
  private readonly rng: Sfc32;
  private readonly keys = new Uint8Array(KEY_COUNT);
  private readonly aimHistory = new Int32Array(AI_REACTION_TICKS);

  ballX = 0;
  ballY = 0;
  private vx = 0;
  private vy = 0;
  playerY = 0;
  aiY = 0;
  private error = 0;

  private _tick = 0;
  private _playerPoints = 0;
  private _cpuPoints = 0;
  private _rally = 0;
  private _longest = 0;
  private _over: EndReason | null = null;
  private histI = 0;

  constructor(seed: Uint8Array) {
    this.rng = Sfc32.fromSeed(seed);
    const mid = clampPaddle((FIELD_H - PADDLE_H) >> 1);
    this.playerY = mid;
    this.aiY = mid;
    this.aimHistory.fill(mid);
    this.serve(false);
  }

  get tick(): number {
    return this._tick;
  }

  get ticksRemaining(): number {
    return RUN_TICKS - this._tick;
  }

  get playerPoints(): number {
    return this._playerPoints;
  }

  get cpuPoints(): number {
    return this._cpuPoints;
  }

  get rally(): number {
    return this._rally;
  }

  get longestRally(): number {
    return this._longest;
  }

  get over(): EndReason | null {
    return this._over;
  }

  get ballVx(): number {
    return this.vx;
  }

  get ballVy(): number {
    return this.vy;
  }

  step(events: readonly InputEvent[]): void {
    if (this._over) throw new Error("game is over");
    for (let i = 0; i < events.length; i++) {
      const event = events[i]!;
      if (event[0] !== this._tick) throw new Error("event tick does not match current tick");
      this.keys[event[1]] = event[2];
    }

    let dir = 0;
    if (this.keys[Key.Up] && !this.keys[Key.Down]) dir = -1;
    else if (this.keys[Key.Down] && !this.keys[Key.Up]) dir = 1;
    this.playerY = clampPaddle(this.playerY + dir * PLAYER_SPEED);

    const delayed = this.aimHistory[this.histI]!;
    this.aimHistory[this.histI] = this.aimNow();
    this.histI++;
    if (this.histI === AI_REACTION_TICKS) this.histI = 0;
    this.aiY = moveToward(this.aiY, delayed, AI_SPEED);

    this.ballX += this.vx;
    this.ballY += this.vy;
    this.bounceWalls();
    this.bouncePaddles();
    this.checkGoals();

    this._tick++;
    if (!this._over && this._tick >= RUN_TICKS) this._over = "time";
  }

  hash(): string {
    const h = new Fnv1a32();
    h.word(this._tick).word(this.ballX).word(this.ballY).word(this.vx).word(this.vy);
    h.word(this.playerY).word(this.aiY).word(this._playerPoints).word(this._cpuPoints);
    h.word(this._rally).word(this._longest).word(this._over === null ? 0 : 1);
    return h.digest();
  }

  /**
   * Chases the ball's current height, not its future path, and only while the
   * ball is travelling toward the computer. The delay and the speed cap are
   * what make a steep return get through.
   */
  private aimNow(): number {
    const ballTop = this.vx > 0 ? this.ballY + this.error : (FIELD_H - BALL) >> 1;
    return clampPaddle(ballTop + (BALL >> 1) - (PADDLE_H >> 1));
  }

  private bounceWalls(): void {
    const maxY = FIELD_H - BALL;
    if (this.ballY < 0) {
      this.ballY = -this.ballY;
      this.vy = -this.vy;
    }
    if (this.ballY > maxY) {
      this.ballY = maxY - (this.ballY - maxY);
      this.vy = -this.vy;
    }
  }

  private bouncePaddles(): void {
    if (this.vx < 0 && overlaps(this.ballX, this.ballY, BALL, BALL, PLAYER_X, this.playerY, PADDLE_W, PADDLE_H)) {
      const [sx, sy] = BOUNCE[bounceBucket(this.ballY, this.playerY)]!;
      this.vx = sx;
      this.vy = sy;
      this.ballX = PLAYER_X + PADDLE_W;
      this.hit();
    } else if (this.vx > 0 && overlaps(this.ballX, this.ballY, BALL, BALL, AI_X, this.aiY, PADDLE_W, PADDLE_H)) {
      const [sx, sy] = BOUNCE[bounceBucket(this.ballY, this.aiY)]!;
      this.vx = -sx;
      this.vy = sy;
      this.ballX = AI_X - BALL;
      this.hit();
    }
  }

  /** A rally counts paddle hits, so a rally cut off by the clock still counts. */
  private hit(): void {
    this._rally++;
    if (this._rally > this._longest) this._longest = this._rally;
  }

  private checkGoals(): void {
    if (this.ballX + BALL < 0) this.point(false);
    else if (this.ballX > FIELD_W) this.point(true);
  }

  private point(playerScored: boolean): void {
    if (playerScored) this._playerPoints++;
    else this._cpuPoints++;
    this._rally = 0;
    this.serve(playerScored);
  }

  /** `toAi` serves toward the computer. Otherwise the serve comes at the player. */
  private serve(toAi: boolean): void {
    this.ballX = (FIELD_W - BALL) >> 1;
    this.ballY = (FIELD_H - BALL) >> 1;
    this.vx = toAi ? SERVE_VX : -SERVE_VX;
    this.vy = SERVE_VY[this.rng.nextInt(SERVE_VY.length)]!;
    this.error = (this.rng.nextInt(17) - 8) * SUB;
  }
}

function moveToward(y: number, target: number, speed: number): number {
  const dy = target - y;
  if (dy > speed) return clampPaddle(y + speed);
  if (dy < -speed) return clampPaddle(y - speed);
  return clampPaddle(target);
}
