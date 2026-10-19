import { clearedSessionCookie, endSession, sessionWallet } from "../../../../server/auth";
import { jsonOk } from "../../../../server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  return jsonOk({ wallet: sessionWallet(request) });
}

export function DELETE(request: Request): Response {
  endSession(request);
  return Response.json({ wallet: null }, { headers: { "cache-control": "no-store", "set-cookie": clearedSessionCookie() } });
}
