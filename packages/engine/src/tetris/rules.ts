/**
 * Ruleset "tetris-v1". Changing any value here changes replay results, so it
 * requires a new ruleset id; tournaments pin the ruleset they were created with.
 */
export const TETRIS_RULESET_ID = "tetris-v1";

export const TICKS_PER_SECOND = 60;
export const RUN_TICKS = 2 * 60 * TICKS_PER_SECOND;

export const BOARD_WIDTH = 10;
/** Total rows including the hidden spawn rows at the top. */
export const BOARD_HEIGHT = 22;
export const HIDDEN_ROWS = 2;

export const PREVIEW_COUNT = 5;

/** Delayed auto shift and auto repeat rate, in ticks. */
export const DAS_TICKS = 10;
export const ARR_TICKS = 2;
export const SOFT_DROP_TICKS = 2;

export const LOCK_DELAY_TICKS = 30;
export const MAX_LOCK_RESETS = 15;

export const LINES_PER_LEVEL = 10;

/**
 * Ticks per row by level (index 0 = level 1), rounded from the guideline curve
 * (0.8 - (level - 1) * 0.007) ^ (level - 1) seconds per row. Precomputed so the
 * engine never calls Math.pow at runtime.
 */
export const GRAVITY_TICKS: readonly number[] = [60, 48, 37, 28, 21, 16, 11, 8, 6, 4, 3, 2, 1];

/** Guideline line clear points, multiplied by the level before the clear. */
export const LINE_CLEAR_POINTS: readonly number[] = [0, 100, 300, 500, 800];
export const COMBO_POINTS = 50;
export const SOFT_DROP_POINTS = 1;
export const HARD_DROP_POINTS = 2;

export function gravityTicks(level: number): number {
  const idx = Math.min(level - 1, GRAVITY_TICKS.length - 1);
  return GRAVITY_TICKS[idx]!;
}
