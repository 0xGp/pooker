import { verifyFreeRun, parseFreeRun } from "../../../../../server/free-runs";
import { jsonError, jsonOk, readJson } from "../../../../../server/http";
import { clientKey, rateLimit } from "../../../../../server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  if (!rateLimit(clientKey(request))) return jsonError("Too many runs. Wait a few minutes and try again.", 429);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = parseFreeRun(body.value, false);
  if (!parsed.ok) return jsonError(parsed.error, parsed.status);
  const verified = verifyFreeRun(parsed.value);
  if (!verified.ok) return jsonError(verified.error, verified.status);
  return jsonOk({ verified: true, score: verified.value.score, lines: verified.value.lines, hash: verified.value.hash });
}
