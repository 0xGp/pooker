import { authenticateDevice, readDeviceAuth } from "../../../../../server/cc-identity";
import { jsonError, jsonOk } from "../../../../../server/http";

export const runtime = "nodejs";

/** GET — public device profile (address + name). */
export async function GET(request: Request): Promise<Response> {
  const headers = readDeviceAuth(request.headers);
  if (!headers.ok) return jsonError(headers.error, headers.status);
  const auth = authenticateDevice(headers.deviceId, headers.deviceSecret);
  if (!auth.ok) return jsonError(auth.error, auth.status);
  return jsonOk({
    deviceId: auth.device.id,
    displayName: auth.device.display_name,
    address: auth.device.address,
    isDev: auth.device.is_dev === 1,
  });
}
