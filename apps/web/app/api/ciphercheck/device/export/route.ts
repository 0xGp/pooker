import { exportPrivateKey, readDeviceAuth } from "../../../../../server/cc-identity";
import { jsonError, jsonOk } from "../../../../../server/http";

export const runtime = "nodejs";

/** POST — export private key after proving device secret. */
export async function POST(request: Request): Promise<Response> {
  const headers = readDeviceAuth(request.headers);
  if (!headers.ok) return jsonError(headers.error, headers.status);
  const result = exportPrivateKey(headers.deviceId, headers.deviceSecret);
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result);
}
