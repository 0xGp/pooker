/** Ruleset "ciphercheck-v1": fog-of-war draughts with flying kings. */
export const CIPHERCHECK_RULESET_ID = "ciphercheck-v1";

export const BOARD = 8;
export const CELLS = BOARD * BOARD;

/** Mid-board rows where a paid Glimpse spell can peek (0-index). */
export const BATTLE_LINE_ROWS = [3, 4] as const;

/** Practice-chip cost to cast Glimpse (Sepolia → cUSDT / ERC-7984). */
export const GLIMPSE_COST = 25;

/** 0 empty, 1 player man, 2 player king, 3 cpu man, 4 cpu king */
export type Cell = 0 | 1 | 2 | 3 | 4;

export type Side = "player" | "cpu";
export type Winner = Side | "draw" | null;

export function isDark(row: number, col: number): boolean {
  return (row + col) % 2 === 1;
}

export function idx(row: number, col: number): number {
  return row * BOARD + col;
}

export function isPlayer(cell: Cell): boolean {
  return cell === 1 || cell === 2;
}

export function isCpu(cell: Cell): boolean {
  return cell === 3 || cell === 4;
}

export function isKing(cell: Cell): boolean {
  return cell === 2 || cell === 4;
}
