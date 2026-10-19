/**
 * Ruleset "sudoku-v1". A higher score is a faster correct solve.
 * Mistakes stay on the score even if the digit is corrected later.
 */
export const SUDOKU_RULESET_ID = "sudoku-v1";

export const TICKS_PER_SECOND = 60;
/** Ten minutes. An unsolved grid at this tick scores nothing. */
export const MAX_TICKS = 10 * 60 * TICKS_PER_SECOND;

export const SCORE_BASE = 100_000;
export const MISTAKE_PENALTY = 2_000;

/** Inclusive clue band the generator aims for. More clues are kept if logic cannot go lower. */
export const CLUE_MIN = 24;
export const CLUE_MAX = 40;

export function scoreOf(ticks: number, mistakes: number, solved: boolean): number {
  if (!solved) return 0;
  const raw = SCORE_BASE - ticks - mistakes * MISTAKE_PENALTY;
  return raw > 0 ? raw : 0;
}
