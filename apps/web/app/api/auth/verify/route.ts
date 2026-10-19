import { sessionCookie, signIn } from "../../../../server/auth";
import { jsonError, readJson, requireChain } from "../../../../server/http";
import { clientKey, rateLimit } from "../../../../server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const chain = requireChain();
  if (!chain.ok) return chain.response;
  if (!rateLimit(`signin:${clientKey(request)}`)) return jsonError("Too many sign-in attempts. Wait a few minutes.", 429);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const { message, signature } = (body.value ?? {}) as Record<string, unknown>;
  if (typeof message !== "string" || typeof signature !== "string" || message.length > 2_000) {
    return jsonError("Send the signed message and its signature.", 400);
  }
  const host = request.headers.get("host");
  if (!host) return jsonError("Missing host header.", 400);
  try {
    const result = await signIn(chain.chain, message, signature, host);
    if (!result.ok) return jsonError(result.error, 401);
    return Response.json(
      { wallet: result.wallet },
      { headers: { "cache-control": "no-store", "set-cookie": sessionCookie(result.sessionId, result.expiresAt) } },
    );
  } catch (error) {
    console.error(error);
    return jsonError("Could not check the signature.", 400);
  }
}
