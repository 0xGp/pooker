import { isSeedHex } from "@skill-arena/engine";
import { isScoreEntry, type ArenaGame, type BoardPeriod, type ChallengeKind, type ScoreEntry } from "./scores";

export interface TodayChallenge {
  readonly day: string;
  readonly seed: string;
  readonly ruleset: string;
}

export interface FreeRunBody {
  readonly game: ArenaGame;
  readonly challenge: ChallengeKind;
  readonly seed: string;
  readonly log: unknown;
  readonly claim: { readonly score: number; readonly hash: string };
}

export interface LeaderboardResponse {
  readonly period: BoardPeriod;
  readonly day: string;
  readonly scores: readonly ScoreEntry[];
  readonly yourBest: number | null;
}

type ApiResult<T> = { ok: true; value: T } | { ok: false; error: string };

function errorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "object" && payload !== null && "error" in payload && typeof payload.error === "string") {
    return payload.error;
  }
  return fallback;
}

async function postJson(path: string, body: unknown): Promise<ApiResult<unknown>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "The server did not respond." };
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) return { ok: false, error: errorMessage(payload, "The server rejected this run.") };
  return { ok: true, value: payload };
}

export async function fetchTodayChallenge(game: ArenaGame = "blockfall"): Promise<TodayChallenge> {
  let response: Response;
  try {
    response = await fetch(`/api/challenges/today?game=${game}`);
  } catch {
    throw new Error("The server did not respond.");
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || typeof payload !== "object" || payload === null) {
    throw new Error(errorMessage(payload, "Could not load today's challenge."));
  }
  const day = "day" in payload ? payload.day : null;
  const seed = "seed" in payload ? payload.seed : null;
  const ruleset = "ruleset" in payload ? payload.ruleset : null;
  if (typeof day !== "string" || !isSeedHex(seed) || typeof ruleset !== "string") {
    throw new Error("Today's challenge was unreadable.");
  }
  return { day, seed, ruleset };
}

export async function verifyFreeRun(body: FreeRunBody): Promise<ApiResult<true>> {
  const result = await postJson("/api/free/runs/verify", body);
  if (!result.ok) return result;
  return { ok: true, value: true };
}

export async function saveFreeRun(body: FreeRunBody & { readonly name: string }): Promise<ApiResult<{ rank: number }>> {
  const result = await postJson("/api/free/runs", body);
  if (!result.ok) return result;
  const rank = typeof result.value === "object" && result.value !== null && "rank" in result.value ? result.value.rank : null;
  if (!Number.isInteger(rank) || (rank as number) < 1) return { ok: false, error: "The server response was unreadable." };
  return { ok: true, value: { rank: rank as number } };
}

export async function fetchLeaderboard(game: ArenaGame, period: BoardPeriod, name?: string): Promise<LeaderboardResponse> {
  const params = new URLSearchParams({ period });
  if (name) params.set("name", name);
  let response: Response;
  try {
    response = await fetch(`/api/leaderboards/${game}?${params.toString()}`);
  } catch {
    throw new Error("The server did not respond.");
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || typeof payload !== "object" || payload === null) {
    throw new Error(errorMessage(payload, "Could not load the leaderboard."));
  }
  const scores = "scores" in payload ? payload.scores : null;
  const day = "day" in payload ? payload.day : null;
  const yourBest = "yourBest" in payload ? payload.yourBest : null;
  const gotPeriod = "period" in payload ? payload.period : null;
  if (!Array.isArray(scores) || !scores.every(isScoreEntry) || typeof day !== "string") {
    throw new Error("The leaderboard was unreadable.");
  }
  if (gotPeriod !== "today" && gotPeriod !== "random" && gotPeriod !== "all") {
    throw new Error("The leaderboard was unreadable.");
  }
  let best: number | null;
  if (yourBest === null) best = null;
  else if (typeof yourBest === "number" && Number.isInteger(yourBest)) best = yourBest;
  else throw new Error("The leaderboard was unreadable.");
  return { period: gotPeriod, day, scores, yourBest: best };
}
