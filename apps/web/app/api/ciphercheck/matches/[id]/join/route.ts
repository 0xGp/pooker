import { readDeviceAuth } from "../../../../../../server/cc-identity";
import { joinMatch } from "../../../../../../server/ciphercheck-match";
import { jsonError, jsonOk, readJson } from "../../../../../../server/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

/** POST — join as p2 or guest watcher (device auth). */
export async function POST(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const headers = readDeviceAuth(request.headers);
  if (!headers.ok) return jsonError(headers.error, headers.status);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = body.value;
  if (typeof raw !== "object" || raw === null) return jsonError("Body must be an object.", 400);
  const o = raw as Record<string, unknown>;
  const as = o.as === "guest" ? "guest" : o.as === "p2" ? "p2" : null;
  if (!as) return jsonError("as must be p2 or guest.", 400);
  const result = joinMatch({
    matchId: id,
    as,
    deviceId: headers.deviceId,
    deviceSecret: headers.deviceSecret,
  });
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result);
}
