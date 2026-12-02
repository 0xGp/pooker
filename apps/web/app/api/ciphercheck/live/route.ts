import { readDeviceAuth } from "../../../../server/cc-identity";
import { listLiveMatches, watchRandomLive } from "../../../../server/ciphercheck-match";
import { jsonError, jsonOk, readJson } from "../../../../server/http";

export const runtime = "nodejs";

/** GET — list live matches for bird’s-eye watch. */
export async function GET(): Promise<Response> {
  return jsonOk({ matches: listLiveMatches() });
}

/** POST — join a random live match as guest (bird’s-eye + gallery chat). */
export async function POST(request: Request): Promise<Response> {
  const headers = readDeviceAuth(request.headers);
  if (!headers.ok) return jsonError(headers.error, headers.status);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = body.value;
  const action =
    typeof raw === "object" && raw !== null && (raw as { action?: string }).action === "watch"
      ? "watch"
      : "watch";
  if (action !== "watch") return jsonError("action must be watch.", 400);
  const result = watchRandomLive({
    deviceId: headers.deviceId,
    deviceSecret: headers.deviceSecret,
  });
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result);
}
