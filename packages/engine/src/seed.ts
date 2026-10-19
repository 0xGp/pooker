import { Fnv1a32 } from "./hash";

const SEED_HEX = /^[0-9a-f]{64}$/;

/** A tournament or free-play seed: 32 bytes as 64 lowercase hex chars. */
export type SeedHex = string;

export function isSeedHex(value: unknown): value is SeedHex {
  return typeof value === "string" && SEED_HEX.test(value);
}

export function parseSeedHex(seed: SeedHex): Uint8Array {
  if (!isSeedHex(seed)) throw new Error("seed must be 64 lowercase hex characters");
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(seed.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/**
 * Expands a text label (for example "daily:2026-10-18") into a seed.
 * Not cryptographic: only for free-play challenges. Tournament seeds are
 * derived server-side with HMAC-SHA256.
 */
export function seedFromLabel(label: string): SeedHex {
  const codes: number[] = [];
  for (let i = 0; i < label.length; i++) codes.push(label.charCodeAt(i) & 0xff, label.charCodeAt(i) >>> 8);
  let x = Number.parseInt(new Fnv1a32().bytes(codes).digest(), 16) | 0;
  let hex = "";
  for (let i = 0; i < 8; i++) {
    x = (x + 0x9e3779b9) | 0;
    let z = x;
    z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
    z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
    z ^= z >>> 15;
    hex += (z >>> 0).toString(16).padStart(8, "0");
  }
  return hex;
}
