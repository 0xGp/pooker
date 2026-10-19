import { randomBytes } from "node:crypto";
import { getAddress, isHex, type Address } from "viem";
import { generateSiweNonce, parseSiweMessage, verifySiweMessage } from "viem/siwe";
import type { ServerChain } from "./chain";
import { getDb } from "./db";

export const SESSION_COOKIE = "seedrush_session";
const NONCE_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function issueNonce(now = Date.now()): string {
  const nonce = generateSiweNonce();
  const db = getDb();
  db.prepare("DELETE FROM siwe_nonces WHERE expires_at < ?").run(now);
  db.prepare("INSERT INTO siwe_nonces (nonce, expires_at) VALUES (?, ?)").run(nonce, now + NONCE_TTL_MS);
  return nonce;
}

/** Checks a Sign-In with Ethereum message and opens a session for its address. */
export async function signIn(
  chain: ServerChain,
  message: string,
  signature: string,
  host: string,
  now = Date.now(),
): Promise<{ ok: true; wallet: Address; sessionId: string; expiresAt: number } | { ok: false; error: string }> {
  if (!isHex(signature)) return { ok: false, error: "Signature must be hex." };
  const parsed = parseSiweMessage(message);
  if (!parsed.address || !parsed.nonce || parsed.chainId === undefined) return { ok: false, error: "Sign-in message is incomplete." };
  if (parsed.domain !== host) return { ok: false, error: "Sign-in message is for another site." };
  if (parsed.chainId !== chain.chain.id) return { ok: false, error: "Sign-in message is for another network." };

  const db = getDb();
  const row = db.prepare("SELECT expires_at, used_at FROM siwe_nonces WHERE nonce = ?").get(parsed.nonce) as
    | { expires_at: number; used_at: number | null }
    | undefined;
  if (!row || row.used_at !== null || row.expires_at < now) return { ok: false, error: "Sign-in request expired. Try again." };

  const valid = await verifySiweMessage(chain.client, {
    message,
    signature,
    domain: host,
    nonce: parsed.nonce,
    time: new Date(now),
  });
  if (!valid) return { ok: false, error: "Signature does not match the wallet." };

  const used = db.prepare("UPDATE siwe_nonces SET used_at = ? WHERE nonce = ? AND used_at IS NULL").run(now, parsed.nonce);
  if (used.changes !== 1) return { ok: false, error: "Sign-in request expired. Try again." };

  const wallet = getAddress(parsed.address);
  const sessionId = randomBytes(32).toString("hex");
  const expiresAt = now + SESSION_TTL_MS;
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now);
  db.prepare("INSERT INTO sessions (id, wallet, expires_at) VALUES (?, ?, ?)").run(sessionId, wallet, expiresAt);
  return { ok: true, wallet, sessionId, expiresAt };
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function sessionWallet(request: Request, now = Date.now()): Address | null {
  const id = readCookie(request, SESSION_COOKIE);
  if (!id || !/^[0-9a-f]{64}$/.test(id)) return null;
  const row = getDb().prepare("SELECT wallet, expires_at FROM sessions WHERE id = ?").get(id) as { wallet: string; expires_at: number } | undefined;
  if (!row || row.expires_at < now) return null;
  return getAddress(row.wallet);
}

export function endSession(request: Request): void {
  const id = readCookie(request, SESSION_COOKIE);
  if (id) getDb().prepare("DELETE FROM sessions WHERE id = ?").run(id);
}

export function sessionCookie(sessionId: string, expiresAt: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Expires=${new Date(expiresAt).toUTCString()}${secure}`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}
