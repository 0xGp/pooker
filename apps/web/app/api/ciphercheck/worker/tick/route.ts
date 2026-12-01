import { ensureDevWallet } from "../../../../../server/cc-identity";
import { workerTick } from "../../../../../server/cc-matchmaking";
import { jsonOk } from "../../../../../server/http";

export const runtime = "nodejs";

/** POST — one matchmaking worker tick (pair queue + expire stale). */
export async function POST(): Promise<Response> {
  ensureDevWallet();
  const result = workerTick();
  return jsonOk(result);
}
