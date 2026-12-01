import { applySeatMove } from "../../../../../../server/ciphercheck-match";
import { jsonError, jsonOk, readJson } from "../../../../../../server/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** POST — apply a legal move for the seated player. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const seatToken = request.headers.get("x-seat-token");
  if (!seatToken) return jsonError("Missing x-seat-token.", 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = body.value;
  if (typeof raw !== "object" || raw === null) return jsonError("Body must be an object.", 400);
  const o = raw as Record<string, unknown>;
  if (!Number.isInteger(o.from) || !Number.isInteger(o.to)) {
    return jsonError("from and to must be integers.", 400);
  }
  const capture =
    o.capture === null || o.capture === undefined
      ? null
      : Number.isInteger(o.capture)
        ? (o.capture as number)
        : NaN;
  if (Number.isNaN(capture as number) && capture !== null) return jsonError("capture must be int or null.", 400);

  const result = applySeatMove({
    matchId: id,
    seatToken,
    from: o.from as number,
    to: o.to as number,
    capture,
  });
  if (!result.ok) return jsonError(result.error, result.status);
  if (!result.view.ok) return jsonError(result.view.error, result.view.status);
  return jsonOk(result.view);
}
