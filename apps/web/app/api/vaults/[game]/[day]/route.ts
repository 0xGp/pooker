import { isArenaGame } from "../../../../../lib/scores";
import { jsonError, jsonOk, requireChain } from "../../../../../server/http";
import { chainToday } from "../../../../../server/chain";
import { listPaidRuns, paidSeed } from "../../../../../server/paid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ game: string; day: string }> }): Promise<Response> {
  const chain = requireChain();
  if (!chain.ok) return chain.response;
  const { game: raw, day: rawDay } = await context.params;
  const game = isArenaGame(raw) ? raw : null;
  const day = Number(rawDay);
  if (!game) return jsonError("Unknown game.", 404);
  if (!Number.isInteger(day) || day < 0) return jsonError("Day must be a whole number.", 400);
  try {
    const today = await chainToday(chain.chain);
    if (day > today) return jsonError("That day has not started.", 404);
    // The shared seed stays secret until its day is over.
    return jsonOk({ game, day, runs: listPaidRuns(game, day), seed: day < today ? paidSeed(game, day) : null });
  } catch (error) {
    console.error(error);
    return jsonError("Could not read the vault from the chain.", 502);
  }
}
