import { queueStake } from "../../../../../../server/ciphercheck-match";
import { jsonError, jsonOk, readJson } from "../../../../../../server/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** POST — queue sealed winner stake (mock amount now; euint on Sepolia later). */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const seatToken = request.headers.get("x-seat-token");
  if (!seatToken) return jsonError("Missing x-seat-token.", 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = body.value;
  if (typeof raw !== "object" || raw === null) return jsonError("Body must be an object.", 400);
  const o = raw as Record<string, unknown>;
  const pick = o.pick === "player" || o.pick === "cpu" ? o.pick : null;
  if (!pick) return jsonError("pick must be player or cpu.", 400);
  if (!Number.isInteger(o.amountMock)) return jsonError("amountMock must be an integer.", 400);

  const result = queueStake({
    matchId: id,
    seatToken,
    pick,
    amountMock: o.amountMock as number,
  });
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result, 201);
}
