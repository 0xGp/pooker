import { isSeedHex, pong, snake, sudoku, tetris, type SeedHex } from "@skill-arena/engine";
import {
  isArenaGame,
  NAME_PATTERN,
  type ArenaGame,
  type BoardPeriod,
  type ChallengeKind,
  type ScoreEntry,
} from "../lib/scores";
import { todayChallenge } from "./challenge";
import { getDb } from "./db";

const HASH_PATTERN = /^[0-9a-f]{8}$/;
const MAX_CLAIMED_SCORE = 1_000_000_000;
const LIST_LIMIT = 100;

export interface FreeRunInput {
  readonly game: ArenaGame;
  readonly challenge: ChallengeKind;
  readonly seed: SeedHex;
  readonly log: unknown;
  readonly claim: { readonly score: number; readonly hash: string };
  readonly name: string | null;
}

export interface VerifiedFreeRun {
  readonly day: string;
  readonly score: number;
  readonly lines: number;
  readonly pieces: number;
  readonly hash: string;
  readonly ruleset: string;
}

type Rejection = { ok: false; status: number; error: string };

export function parseFreeRun(raw: unknown, requireName: boolean): { ok: true; value: FreeRunInput } | Rejection {
  if (typeof raw !== "object" || raw === null) return { ok: false, status: 400, error: "Request body must be an object." };
  const body = raw as Record<string, unknown>;
  if (body.challenge !== "daily" && body.challenge !== "random") {
    return { ok: false, status: 400, error: "Challenge must be daily or random." };
  }
  const game = body.game === undefined ? "blockfall" : body.game;
  if (!isArenaGame(game)) return { ok: false, status: 400, error: "Unknown game." };
  if (!isSeedHex(body.seed)) return { ok: false, status: 400, error: "Seed must be 64 lowercase hex characters." };
  const claim = body.claim;
  if (typeof claim !== "object" || claim === null) return { ok: false, status: 400, error: "Claim must include a score and a hash." };
  const score = (claim as Record<string, unknown>).score;
  const hash = (claim as Record<string, unknown>).hash;
  if (!Number.isInteger(score) || (score as number) < 0 || (score as number) > MAX_CLAIMED_SCORE) {
    return { ok: false, status: 400, error: "Score must be a whole number." };
  }
  if (typeof hash !== "string" || !HASH_PATTERN.test(hash)) return { ok: false, status: 400, error: "Hash must be 8 lowercase hex characters." };

  let name: string | null = null;
  if (requireName || typeof body.name === "string") {
    if (typeof body.name !== "string" || !NAME_PATTERN.test(body.name.trim())) {
      return { ok: false, status: 400, error: "Use 2 to 16 letters, numbers, spaces, dots, dashes or underscores." };
    }
    name = body.name.trim();
  }

  return {
    ok: true,
    value: { game, challenge: body.challenge, seed: body.seed, log: body.log, claim: { score: score as number, hash }, name },
  };
}

export interface ReplayedRun {
  readonly score: number;
  readonly lines: number;
  readonly pieces: number;
  readonly ticks: number;
  readonly hash: string;
  readonly ruleset: string;
}

/**
 * Replays a log from its seed and checks the claim. `lines` and `pieces` are the two
 * leaderboard stats: Blockfall lines and pieces, paddle longest rally and computer
 * points, sudoku mistakes and ticks, snake length and apples.
 */
export function replayRun(
  game: ArenaGame,
  seed: SeedHex,
  log: unknown,
  claim: { readonly score: number; readonly hash: string },
): { ok: true; value: ReplayedRun } | { ok: false; error: string } {
  switch (game) {
    case "blockfall": {
      const v = tetris.verifyTetrisRun(seed, log, claim);
      if (!v.ok) return { ok: false, error: v.reason };
      return { ok: true, value: { score: v.value.score, lines: v.value.lines, pieces: v.value.pieces, ticks: v.value.ticks, hash: v.value.hash, ruleset: tetris.TETRIS_RULESET_ID } };
    }
    case "paddle": {
      const v = pong.verifyPaddleRun(seed, log, claim);
      if (!v.ok) return { ok: false, error: v.reason };
      return { ok: true, value: { score: v.value.score, lines: v.value.longestRally, pieces: v.value.cpuPoints, ticks: v.value.ticks, hash: v.value.hash, ruleset: pong.PADDLE_RULESET_ID } };
    }
    case "sudoku": {
      const v = sudoku.verifySudokuRun(seed, log, claim);
      if (!v.ok) return { ok: false, error: v.reason };
      return { ok: true, value: { score: v.value.score, lines: v.value.mistakes, pieces: v.value.ticks, ticks: v.value.ticks, hash: v.value.hash, ruleset: sudoku.SUDOKU_RULESET_ID } };
    }
    case "snake": {
      const v = snake.verifySnakeRun(seed, log, claim);
      if (!v.ok) return { ok: false, error: v.reason };
      return { ok: true, value: { score: v.value.score, lines: v.value.length, pieces: v.value.apples, ticks: v.value.ticks, hash: v.value.hash, ruleset: snake.SNAKE_RULESET_ID } };
    }
    default: {
      const exhaustive: never = game;
      return { ok: false, error: `Unknown game ${String(exhaustive)}.` };
    }
  }
}

/** Replays the log from the seed. Daily runs must use the server's seed for today. */
export function verifyFreeRun(input: FreeRunInput, now = new Date()): { ok: true; value: VerifiedFreeRun } | Rejection {
  const issued = todayChallenge(input.game, now);
  if (input.challenge === "daily" && input.seed !== issued.seed) {
    return { ok: false, status: 400, error: "This seed is not today's challenge." };
  }
  const replay = replayRun(input.game, input.seed, input.log, input.claim);
  if (!replay.ok) return { ok: false, status: 400, error: replay.error };
  const { score, lines, pieces, hash, ruleset } = replay.value;
  return { ok: true, value: { day: issued.day, score, lines, pieces, hash, ruleset } };
}

interface StoredRun extends ScoreEntry {
  readonly pieces: number;
  readonly game: ArenaGame;
}

function readEntry(row: unknown): StoredRun {
  if (typeof row !== "object" || row === null) throw new Error("stored run is invalid");
  const r = row as Record<string, unknown>;
  const challenge = r.challenge === "daily" || r.challenge === "random" ? r.challenge : null;
  const game = isArenaGame(r.game) ? r.game : r.game === undefined ? "blockfall" : null;
  if (
    typeof r.id !== "string" ||
    typeof r.name !== "string" ||
    typeof r.score !== "number" ||
    typeof r.lines !== "number" ||
    typeof r.pieces !== "number" ||
    typeof r.seed !== "string" ||
    challenge === null ||
    game === null ||
    typeof r.day !== "string" ||
    typeof r.played_at !== "string" ||
    typeof r.hash !== "string"
  ) {
    throw new Error("stored run is invalid");
  }
  return {
    id: r.id,
    name: r.name,
    score: r.score,
    lines: r.lines,
    pieces: r.pieces,
    seed: r.seed,
    challenge,
    game,
    day: r.day,
    playedAt: r.played_at,
    hash: r.hash,
  };
}

function boardWhere(entry: Pick<StoredRun, "game" | "challenge" | "day">): { sql: string; params: string[] } {
  switch (entry.challenge) {
    case "daily":
      return { sql: "game = ? AND challenge = 'daily' AND day = ?", params: [entry.game, entry.day] };
    case "random":
      return { sql: "game = ? AND challenge = 'random'", params: [entry.game] };
    default: {
      const exhaustive: never = entry.challenge;
      throw new Error(`unknown challenge ${String(exhaustive)}`);
    }
  }
}

function rankOf(entry: Pick<StoredRun, "id" | "score" | "playedAt" | "game" | "challenge" | "day">): number {
  const board = boardWhere(entry);
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) + 1 AS rank FROM free_runs
       WHERE ${board.sql}
         AND (score > ? OR (score = ? AND played_at < ?) OR (score = ? AND played_at = ? AND id < ?))`,
    )
    .get(...board.params, entry.score, entry.score, entry.playedAt, entry.score, entry.playedAt, entry.id) as
    | { rank: number }
    | undefined;
  if (!row || typeof row.rank !== "number") throw new Error("rank query failed");
  return row.rank;
}

export function saveFreeRun(input: FreeRunInput & { readonly name: string }, verified: VerifiedFreeRun): StoredRun & { rank: number } {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM free_runs WHERE game = ? AND name = ? AND seed = ? AND hash = ? AND challenge = ?")
    .get(input.game, input.name, input.seed, verified.hash, input.challenge);
  const entry = existing ? readEntry(existing) : insertRun(input, verified);
  return { ...entry, rank: rankOf(entry) };
}

function insertRun(input: FreeRunInput & { readonly name: string }, verified: VerifiedFreeRun): StoredRun {
  const entry: StoredRun = {
    id: crypto.randomUUID(),
    name: input.name,
    score: verified.score,
    lines: verified.lines,
    pieces: verified.pieces,
    seed: input.seed,
    challenge: input.challenge,
    game: input.game,
    day: verified.day,
    playedAt: new Date().toISOString(),
    hash: verified.hash,
  };
  getDb()
    .prepare(
      `INSERT INTO free_runs (id, name, score, lines, pieces, seed, challenge, day, played_at, hash, ruleset, game)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      entry.id,
      entry.name,
      entry.score,
      entry.lines,
      entry.pieces,
      entry.seed,
      entry.challenge,
      entry.day,
      entry.playedAt,
      entry.hash,
      verified.ruleset,
      entry.game,
    );
  return entry;
}

export function listScores(game: ArenaGame, period: BoardPeriod, name: string | null): { day: string; scores: ScoreEntry[]; yourBest: number | null } {
  const day = todayChallenge(game).day;
  const db = getDb();
  let rows: unknown[];
  switch (period) {
    case "today":
      rows = db.prepare("SELECT * FROM free_runs WHERE game = ? AND challenge = 'daily' AND day = ? ORDER BY score DESC, played_at ASC, id ASC LIMIT ?").all(game, day, LIST_LIMIT);
      break;
    case "random":
      rows = db.prepare("SELECT * FROM free_runs WHERE game = ? AND challenge = 'random' ORDER BY score DESC, played_at ASC, id ASC LIMIT ?").all(game, LIST_LIMIT);
      break;
    case "all":
      rows = db.prepare("SELECT * FROM free_runs WHERE game = ? ORDER BY score DESC, played_at ASC, id ASC LIMIT ?").all(game, LIST_LIMIT);
      break;
    default: {
      const exhaustive: never = period;
      throw new Error(`unknown period ${String(exhaustive)}`);
    }
  }
  const scores = rows.map(readEntry);
  let yourBest: number | null = null;
  if (name && period === "today") {
    const best = db
      .prepare("SELECT MAX(score) AS best FROM free_runs WHERE game = ? AND challenge = 'daily' AND day = ? AND name = ? COLLATE NOCASE")
      .get(game, day, name) as { best: number | null } | undefined;
    yourBest = typeof best?.best === "number" ? best.best : null;
  }
  return { day, scores, yourBest };
}
