import { getMatchView } from "../../../../../server/ciphercheck-match";
import { jsonError, jsonOk } from "../../../../../server/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** GET — fog view for the seat identified by `x-seat-token` header. */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const seatToken = request.headers.get("x-seat-token") ?? new URL(request.url).searchParams.get("seatToken");
  if (!seatToken) return jsonError("Missing x-seat-token.", 401);
  const view = getMatchView(id, seatToken);
  if (!view.ok) return jsonError(view.error, view.status);
  return jsonOk(view);
}
