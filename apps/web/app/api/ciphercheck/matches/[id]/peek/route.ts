import { castPeek } from "../../../../../../server/ciphercheck-match";
import { jsonError, jsonOk } from "../../../../../../server/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** POST — pay mock chips to Peek battle line; queues money intent for Sepolia. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const seatToken = request.headers.get("x-seat-token");
  if (!seatToken) return jsonError("Missing x-seat-token.", 401);
  const result = castPeek({ matchId: id, seatToken });
  if (!result.ok) return jsonError(result.error, result.status);
  if (!result.view.ok) return jsonError(result.view.error, result.view.status);
  return jsonOk({ ...result.view, cost: result.cost, peekNotify: result.notify });
}
