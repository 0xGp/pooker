import { pong, seedFromLabel, snake, sudoku, tetris } from "@skill-arena/engine";
import { dailyLabel, utcDay, type ArenaGame } from "../lib/scores";

export interface IssuedChallenge {
  readonly day: string;
  readonly seed: string;
  readonly ruleset: string;
  readonly game: ArenaGame;
}

/** The free-play seed every player shares for this game on the current UTC day. */
export function todayChallenge(game: ArenaGame = "blockfall", now = new Date()): IssuedChallenge {
  const day = utcDay(now);
  switch (game) {
    case "blockfall":
      return { day, seed: seedFromLabel(dailyLabel(day)), ruleset: tetris.TETRIS_RULESET_ID, game };
    case "paddle":
      return { day, seed: seedFromLabel(`paddle:${day}`), ruleset: pong.PADDLE_RULESET_ID, game };
    case "sudoku":
      return { day, seed: seedFromLabel(`sudoku:${day}`), ruleset: sudoku.SUDOKU_RULESET_ID, game };
    case "snake":
      return { day, seed: seedFromLabel(`snake:${day}`), ruleset: snake.SNAKE_RULESET_ID, game };
    default: {
      const exhaustive: never = game;
      throw new Error(`unknown game ${String(exhaustive)}`);
    }
  }
}

export function parseArenaGame(value: string | null): ArenaGame | null {
  switch (value) {
    case null:
    case "blockfall":
      return "blockfall";
    case "paddle":
      return "paddle";
    case "sudoku":
      return "sudoku";
    case "snake":
      return "snake";
    default:
      return null;
  }
}
