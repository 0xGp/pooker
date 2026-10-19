import { COMBO_POINTS, LINE_CLEAR_POINTS } from "./rules";

export interface ScoringState {
  /** -1 when no combo is running; 0 after the first clear of a chain. */
  readonly combo: number;
  readonly backToBack: boolean;
}

export interface LineClearAward extends ScoringState {
  readonly points: number;
}

/**
 * Guideline scoring subset for one lock. `level` is the level before the clear.
 * Only a Tetris is "difficult" in tetris-v1 (no T-Spins), so Single/Double/Triple
 * break a back-to-back chain and a lock with no clear keeps it.
 */
export function lineClearAward(cleared: number, level: number, state: ScoringState): LineClearAward {
  if (cleared === 0) return { points: 0, combo: -1, backToBack: state.backToBack };
  const difficult = cleared === 4;
  let points = LINE_CLEAR_POINTS[cleared]! * level;
  if (difficult && state.backToBack) points = (points * 3) / 2;
  const combo = state.combo + 1;
  if (combo > 0) points += COMBO_POINTS * combo * level;
  return { points, combo, backToBack: difficult };
}
