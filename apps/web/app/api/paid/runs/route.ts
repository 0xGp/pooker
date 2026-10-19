import { sessionWallet } from "../../../../server/auth";
import { jsonError, jsonOk, readJson } from "../../../../server/http";
import { finishPaidRun } from "../../../../server/paid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HASH_PATTERN = /^[0-9a-f]{8}$/;

export async function POST(request: Request): Promise<Response> {
  const wallet = sessionWallet(request);
  if (!wallet) return jsonError("Sign in with your wallet first.", 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const { ticket, log, claim } = (body.value ?? {}) as Record<string, unknown>;
  if (typeof ticket !== "string" || !/^[0-9a-f-]{36}$/.test(ticket)) return jsonError("Ticket is missing.", 400);
  const score = (claim as Record<string, unknown> | null)?.score;
  const hash = (claim as Record<string, unknown> | null)?.hash;
  if (!Number.isInteger(score) || (score as number) < 0 || typeof hash !== "string" || !HASH_PATTERN.test(hash)) {
    return jsonError("Claim must include a score and a hash.", 400);
  }
  const result = finishPaidRun(wallet, ticket, log, { score: score as number, hash });
  if (!result.ok) return jsonError(result.error, result.status);
  return jsonOk(result.value);
}
