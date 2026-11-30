/**
 * Ruleset "cipherfleet-v1": Sudoku-Battleship incomplete-information game.
 * Fleet cells carry digits from a Sudoku solution. Hits leak one digit clue.
 * Win by sinking the fleet or solving the Relic Sudoku from stolen clues.
 */
export const CIPHERFLEET_RULESET_ID = "cipherfleet-v1";

export const BOARD = 9;
export const CELLS = BOARD * BOARD;

/** Classic Battleship lengths; 17 cells — enough clues to race a Relic Sudoku. */
export const SHIP_LENGTHS: readonly number[] = [5, 4, 3, 3, 2];

export const SHIP_CELLS = SHIP_LENGTHS.reduce((a, b) => a + b, 0);

/** Three Relic Gem nodes in the Season 5 story frame (not an open world). */
export const RELIC_NODES = 3;

export type ShotResult = "miss" | "hit" | "sunk" | "repeat";
export type WinKind = "fleet" | "relic" | null;
