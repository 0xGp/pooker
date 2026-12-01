import { readDeviceAuth } from "../../../../server/cc-identity";
import { createMatch } from "../../../../server/ciphercheck-match";
import { jsonError, jsonOk, readJson } from "../../../../server/http";

export const runtime = "nodejs";

/** POST — create PvP lobby or CPU match (requires device headers). */
export async function POST(request: Request): Promise<Response> {
  const headers = readDeviceAuth(request.headers);
  if (!headers.ok) return jsonError(headers.error, headers.status);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = body.value;
  if (typeof raw !== "object" || raw === null) return jsonError("Body must be an object.", 400);
  const o = raw as Record<string, unknown>;
  const mode = o.mode === "cpu" ? "cpu" : o.mode === "pvp" ? "pvp" : null;
  if (!mode) return jsonError("mode must be pvp or cpu.", 400);
  const created = createMatch({
    mode,
    deviceId: headers.deviceId,
    deviceSecret: headers.deviceSecret,
  });
  if (!created.ok) return jsonError(created.error, created.status);
  return jsonOk(created, 201);
}
