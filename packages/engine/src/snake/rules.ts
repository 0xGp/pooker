/**
 * Ruleset "snake-v1". The board is a grid of whole cells and the edges wrap around,
 * so the only way to crash is into your own body.
 * Changing a value here changes replays and needs a new ruleset id.
 */
export const SNAKE_RULESET_ID = "snake-v1";

export const TICKS_PER_SECOND = 60;
/** Upper bound on one run, so every log and every paid ticket has a fixed length. */
export const MAX_TICKS = 5 * 60 * TICKS_PER_SECOND;

export const COLS = 24;
export const ROWS = 18;
export const CELLS = COLS * ROWS;

export const START_LENGTH = 3;
/** Turns waiting for the next move. Extra presses are dropped. */
export const TURN_QUEUE = 2;

/** One speed level per this many apples, up to MAX_LEVEL. */
export const APPLES_PER_LEVEL = 5;
export const MAX_LEVEL = 5;
/** Ticks between moves at level 1. Each level takes one tick off. */
export const BASE_MOVE_TICKS = 9;

/** An apple is worth 10 points times the speed level it was eaten at. */
export const APPLE_POINTS = 10;

export function levelFor(apples: number): number {
  const level = 1 + Math.floor(apples / APPLES_PER_LEVEL);
  return level > MAX_LEVEL ? MAX_LEVEL : level;
}

export function moveTicksFor(level: number): number {
  return BASE_MOVE_TICKS - level;
}
