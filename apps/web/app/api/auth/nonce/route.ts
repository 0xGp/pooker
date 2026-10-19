import { issueNonce } from "../../../../server/auth";
import { jsonError, jsonOk, requireChain } from "../../../../server/http";
import { clientKey, rateLimit } from "../../../../server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Response {
  const chain = requireChain();
  if (!chain.ok) return chain.response;
  if (!rateLimit(`nonce:${clientKey(request)}`)) return jsonError("Too many sign-in attempts. Wait a few minutes.", 429);
  return jsonOk({ nonce: issueNonce(), chainId: chain.chain.chain.id });
}
