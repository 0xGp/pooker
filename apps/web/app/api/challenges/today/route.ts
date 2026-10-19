import { parseArenaGame, todayChallenge } from "../../../../server/challenge";
import { jsonError, jsonOk } from "../../../../server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  const game = parseArenaGame(new URL(request.url).searchParams.get("game"));
  if (!game) return jsonError("Unknown game.", 400);
  return jsonOk(todayChallenge(game));
}
