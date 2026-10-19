import { serverChain, type ServerChain } from "./chain";

const MAX_BODY_BYTES = 96 * 1024;

export function requireChain(): { ok: true; chain: ServerChain } | { ok: false; response: Response } {
  const chain = serverChain();
  if (!chain) return { ok: false, response: jsonError("Paid play is not configured on this server.", 503) };
  return { ok: true, chain };
}

export function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
}

export function jsonOk(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { ok: false, response: jsonError("Request is too large.", 413) };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: jsonError("Request body must be JSON.", 400) };
  }
}
