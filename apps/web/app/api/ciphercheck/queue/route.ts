import { readDeviceAuth } from "../../../../server/cc-identity";
import { cancelQueue, enqueueRandom, queueStatus } from "../../../../server/cc-matchmaking";
import { jsonError, jsonOk, readJson } from "../../../../server/http";

export const runtime = "nodejs";

/** GET — current random-match queue status. */
export async function GET(request: Request): Promise<Response> {
  const headers = readDeviceAuth(request.headers);
  if (!headers.ok) return jsonError(headers.error, headers.status);
  const result = queueStatus(headers.deviceId, headers.deviceSecret);
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result);
}

/** POST { action: "join" | "cancel" } — enter or leave random PvP queue. */
export async function POST(request: Request): Promise<Response> {
  const headers = readDeviceAuth(request.headers);
  if (!headers.ok) return jsonError(headers.error, headers.status);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const raw = body.value;
  if (typeof raw !== "object" || raw === null) return jsonError("Body must be an object.", 400);
  const action = (raw as Record<string, unknown>).action;
  if (action === "cancel") {
    const result = cancelQueue(headers.deviceId, headers.deviceSecret);
    if (!result.ok) return jsonError(result.error, result.status);
    return jsonOk(result);
  }
  if (action === "join") {
    const result = enqueueRandom(headers.deviceId, headers.deviceSecret);
    if (!result.ok) return jsonError(result.error, result.status);
    return jsonOk(result);
  }
  return jsonError("action must be join or cancel.", 400);
}
