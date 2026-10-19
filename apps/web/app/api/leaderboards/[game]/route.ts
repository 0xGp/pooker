import { isArenaGame, NAME_PATTERN, type BoardPeriod } from "../../../../lib/scores";
import { listScores } from "../../../../server/free-runs";
import { jsonError, jsonOk } from "../../../../server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parsePeriod(value: string | null): BoardPeriod | null {
  switch (value) {
    case null:
    case "today":
      return "today";
    case "random":
      return "random";
    case "all":
      return "all";
    default:
      return null;
  }
}

export async function GET(request: Request, context: { params: Promise<{ game: string }> }): Promise<Response> {
  const { game: raw } = await context.params;
  const game = isArenaGame(raw) ? raw : null;
  if (!game) return jsonError("Unknown game.", 404);
  const url = new URL(request.url);
  const period = parsePeriod(url.searchParams.get("period"));
  if (!period) return jsonError("Period must be today, random, or all.", 400);
  const nameParam = url.searchParams.get("name");
  const name = nameParam !== null && NAME_PATTERN.test(nameParam.trim()) ? nameParam.trim() : null;
  try {
    const board = listScores(game, period, name);
    return jsonOk({ period, day: board.day, scores: board.scores, yourBest: board.yourBest });
  } catch (error) {
    console.error(error);
    return jsonError("Could not load the leaderboard.", 500);
  }
}
