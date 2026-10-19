export type ChallengeKind = "daily" | "random";

export type BoardPeriod = "today" | "random" | "all";

export type ArenaGame = "blockfall" | "paddle" | "sudoku" | "snake";

export function isArenaGame(value: unknown): value is ArenaGame {
  return value === "blockfall" || value === "paddle" || value === "sudoku" || value === "snake";
}

export const GAME_LABEL: Record<ArenaGame, string> = {
  blockfall: "Blockfall",
  paddle: "Paddle Duel",
  sudoku: "Sudoku",
  snake: "Snake",
};

/** Second column on the leaderboard. Blockfall lines, paddle's longest rally, sudoku mistakes, snake length. */
export const STAT_LABEL: Record<ArenaGame, string> = {
  blockfall: "Lines",
  paddle: "Best rally",
  sudoku: "Mistakes",
  snake: "Length",
};

/** A score the Next.js server accepted after replaying the run. */
export interface ScoreEntry {
  readonly id: string;
  readonly name: string;
  readonly score: number;
  readonly lines: number;
  readonly seed: string;
  readonly challenge: ChallengeKind;
  readonly day: string;
  readonly playedAt: string;
  readonly hash: string;
}

export const NAME_PATTERN = /^[A-Za-z0-9 _.-]{2,16}$/;

/** UTC calendar day. The server uses this so every player shares one daily seed. */
export function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function dailyLabel(day: string): string {
  return `daily:${day}`;
}

export function formatDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function isScoreEntry(value: unknown): value is ScoreEntry {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    Number.isInteger(v.score) &&
    Number.isInteger(v.lines) &&
    typeof v.seed === "string" &&
    (v.challenge === "daily" || v.challenge === "random") &&
    typeof v.day === "string" &&
    typeof v.playedAt === "string" &&
    typeof v.hash === "string"
  );
}
