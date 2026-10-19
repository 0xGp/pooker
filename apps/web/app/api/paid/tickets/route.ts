import { isArenaGame } from "../../../../lib/scores";
import { sessionWallet } from "../../../../server/auth";
import { jsonError, jsonOk, readJson, requireChain } from "../../../../server/http";
import { issueTicket } from "../../../../server/paid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const chain = requireChain();
  if (!chain.ok) return chain.response;
  const wallet = sessionWallet(request);
  if (!wallet) return jsonError("Sign in with your wallet first.", 401);
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const game = (body.value as Record<string, unknown> | null)?.game;
  if (!isArenaGame(game)) return jsonError("Unknown game.", 400);
  try {
    const result = await issueTicket(chain.chain, wallet, game);
    if (!result.ok) return jsonError(result.error, result.status);
    return jsonOk(result.value, 201);
  } catch (error) {
    console.error(error);
    return jsonError("Could not check your entry on chain.", 502);
  }
}
