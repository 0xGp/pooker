import { sessionWallet } from "../../../server/auth";
import { jsonError, jsonOk } from "../../../server/http";
import { serverChain } from "../../../server/chain";
import { vaultsSnapshot } from "../../../server/paid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const chain = serverChain();
  if (!chain) return jsonOk({ configured: false });
  try {
    const snapshot = await vaultsSnapshot(chain, sessionWallet(request));
    return jsonOk({ configured: true, ...snapshot });
  } catch (error) {
    console.error(error);
    return jsonError("Could not read the vaults from the chain.", 502);
  }
}
