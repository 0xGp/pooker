import { parseFreeRun, saveFreeRun, verifyFreeRun } from "../../../../server/free-runs";
import { jsonError, jsonOk, readJson } from "../../../../server/http";
import { clientKey, rateLimit } from "../../../../server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  if (!rateLimit(clientKey(request))) return jsonError("Too many runs. Wait a few minutes and try again.", 429);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const parsed = parseFreeRun(body.value, true);
  if (!parsed.ok) return jsonError(parsed.error, parsed.status);
  if (parsed.value.name === null) return jsonError("Use 2 to 16 letters, numbers, spaces, dots, dashes or underscores.", 400);
  const verified = verifyFreeRun(parsed.value);
  if (!verified.ok) return jsonError(verified.error, verified.status);
  try {
    const saved = saveFreeRun({ ...parsed.value, name: parsed.value.name }, verified.value);
    return jsonOk(
      { id: saved.id, rank: saved.rank, score: saved.score, lines: saved.lines, hash: saved.hash, challenge: saved.challenge, day: saved.day },
      201,
    );
  } catch (error) {
    console.error(error);
    return jsonError("Could not save this score.", 500);
  }
}
