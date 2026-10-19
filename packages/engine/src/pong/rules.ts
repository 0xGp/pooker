/**
 * Ruleset "paddle-v1". Positions are integer subpixels (1 px = 256).
 * Bounce speeds are literals, so the simulation never calls trig or sqrt.
 * Changing a value here changes replays and needs a new ruleset id.
 */
export const PADDLE_RULESET_ID = "paddle-v1";

export const TICKS_PER_SECOND = 60;
export const RUN_TICKS = 2 * 60 * TICKS_PER_SECOND;

export const SUB = 256;
export const FIELD_PX_W = 240;
export const FIELD_PX_H = 160;
export const FIELD_W = FIELD_PX_W * SUB;
export const FIELD_H = FIELD_PX_H * SUB;

export const PADDLE_W = 4 * SUB;
export const PADDLE_H = 24 * SUB;
export const BALL = 4 * SUB;
export const PLAYER_X = 10 * SUB;
export const AI_X = FIELD_W - 10 * SUB - PADDLE_W;

/** Player is quicker than the ball's steepest vertical speed. The computer is not. */
export const PLAYER_SPEED = 2 * SUB;
export const AI_SPEED = SUB;
export const AI_REACTION_TICKS = 10;

/** [speed to the right, vertical speed], one row per paddle zone from top to bottom. */
export const BOUNCE: readonly (readonly [number, number])[] = [
  [380, -420],
  [440, -300],
  [500, -160],
  [540, 0],
  [500, 160],
  [440, 300],
  [380, 420],
];

export const SERVE_VX = 420;
export const SERVE_VY: readonly number[] = [-200, -100, 0, 100, 200];

export function clampPaddle(y: number): number {
  if (y < 0) return 0;
  const max = FIELD_H - PADDLE_H;
  if (y > max) return max;
  return y;
}

/** 0 at the top of the paddle, 6 at the bottom. */
export function bounceBucket(ballY: number, paddleY: number): number {
  const ballCenter = ballY + (BALL >> 1);
  const paddleCenter = paddleY + (PADDLE_H >> 1);
  const half = PADDLE_H >> 1;
  let offset = ballCenter - paddleCenter;
  if (offset < -half) offset = -half;
  if (offset > half) offset = half;
  const t = offset + half;
  let bucket = ((t * BOUNCE.length) / PADDLE_H) | 0;
  if (bucket < 0) bucket = 0;
  if (bucket >= BOUNCE.length) bucket = BOUNCE.length - 1;
  return bucket;
}
