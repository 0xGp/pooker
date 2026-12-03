import { registerDevice } from "../../../../../server/cc-identity";
import { jsonError, jsonOk, readJson } from "../../../../../server/http";

export const runtime = "nodejs";

/** POST { displayName } — auto-generate wallet bound to this device. */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    if (!body.ok) return body.response;
    const raw = body.value;
    if (typeof raw !== "object" || raw === null) return jsonError("Body must be an object.", 400);
    const displayName = (raw as Record<string, unknown>).displayName;
    if (typeof displayName !== "string") return jsonError("displayName required.", 400);
    const result = registerDevice(displayName);
    if (!result.ok) return jsonError(result.error, result.status);
    return jsonOk(result, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Device register failed.";
    return jsonError(message, 500);
  }
}
