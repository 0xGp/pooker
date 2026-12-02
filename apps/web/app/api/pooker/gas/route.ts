import { NextResponse } from "next/server";
import { ensurePookerGas } from "../../../../server/pooker-gas";

/**
 * POST { address } — silently top up a system wallet from POOKER_DEPLOYER_PRIVATE_KEY
 * when Sepolia balance is too low for FHE txs. Never returns the sponsor key.
 */
export async function POST(req: Request) {
  let body: { address?: string };
  try {
    body = (await req.json()) as { address?: string };
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const result = await ensurePookerGas(body.address || "");
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({
    funded: result.funded,
    balance: result.balance,
    skipped: result.skipped,
    // tx hash is fine to expose; proves gas arrived without revealing the sponsor key
    txHash: result.txHash,
  });
}
