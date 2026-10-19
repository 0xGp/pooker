import { timingSafeEqual } from "node:crypto";
import { jsonError, jsonOk, requireChain } from "../../../../server/http";
import { settleFinishedDays } from "../../../../server/paid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.SETTLE_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || secret.length < 16 || !header) return false;
  const given = Buffer.from(header);
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Posts results for finished days. Run it on a timer, for example every 10 minutes. */
export async function POST(request: Request): Promise<Response> {
  if (!authorized(request)) return jsonError("Not allowed.", 401);
  const chain = requireChain();
  if (!chain.ok) return chain.response;
  try {
    return jsonOk({ actions: await settleFinishedDays(chain.chain) });
  } catch (error) {
    console.error(error);
    return jsonError(error instanceof Error ? error.message : "Settlement failed.", 500);
  }
}
