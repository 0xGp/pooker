import { listChat, postChat } from "../../../../../../server/ciphercheck-match";
import { jsonError, jsonOk, readJson } from "../../../../../../server/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** GET ?seatToken=&after= — table + whisper messages visible to this seat. */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const url = new URL(request.url);
  const seatToken = request.headers.get("x-seat-token") ?? url.searchParams.get("seatToken");
  if (!seatToken) return jsonError("Missing x-seat-token.", 401);
  const after = Number(url.searchParams.get("after") ?? "0");
  const result = listChat(id, seatToken, Number.isFinite(after) ? after : 0);
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result);
}

/** POST — send table or whisper message. */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const seatToken = request.headers.get("x-seat-token");
  if (!seatToken) return jsonError("Missing x-seat-token.", 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = body.value;
  if (typeof raw !== "object" || raw === null) return jsonError("Body must be an object.", 400);
  const o = raw as Record<string, unknown>;
  const channel =
    o.channel === "whisper" ? "whisper" : o.channel === "gallery" ? "gallery" : o.channel === "table" ? "table" : null;
  if (!channel) return jsonError("channel must be table, whisper, or gallery.", 400);
  if (typeof o.body !== "string") return jsonError("body required.", 400);
  const toSeat = o.toSeat === "p1" || o.toSeat === "p2" ? o.toSeat : undefined;
  const result = postChat({
    matchId: id,
    seatToken,
    channel,
    body: o.body,
    ...(toSeat ? { toSeat } : {}),
  });
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result, 201);
}
