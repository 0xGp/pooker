import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { getDb } from "./db";

const NAME_RE = /^[A-Za-z0-9 ._-]{2,24}$/;
const DEV_NAME = "Computer";

export type DevicePublic = {
  deviceId: string;
  displayName: string;
  address: `0x${string}`;
  isDev: boolean;
};

type DeviceRow = {
  id: string;
  device_secret_hash: string;
  display_name: string;
  address: string;
  private_key: string;
  is_dev: number;
  created_at: string;
};

function nowIso(): string {
  return new Date().toISOString();
}

function hashSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

function secretsEqual(a: string, bHash: string): boolean {
  const aHash = Buffer.from(hashSecret(a), "hex");
  const b = Buffer.from(bHash, "hex");
  if (aHash.length !== b.length) return false;
  return timingSafeEqual(aHash, b);
}

function normalizeName(name: string): string | null {
  const trimmed = name.trim();
  if (!NAME_RE.test(trimmed)) return null;
  return trimmed;
}

/**
 * Register a device: auto-generate an Ethereum wallet, bind display name.
 * Private key is returned once for local storage / later export from this API with the device secret.
 *
 * Randomness today: OS CSPRNG via viem. On Sepolia, seating / first-move can use FHE.rand
 * (unbiasable under encryption) — better than client Math.random for fairness.
 */
export function registerDevice(displayName: string):
  | {
      ok: true;
      deviceId: string;
      deviceSecret: string;
      displayName: string;
      address: `0x${string}`;
      privateKey: `0x${string}`;
      note: string;
    }
  | { ok: false; error: string; status: number } {
  const name = normalizeName(displayName);
  if (!name) {
    return {
      ok: false,
      error: "Name must be 2–24 letters, numbers, spaces, dots, dashes or underscores.",
      status: 400,
    };
  }

  const privateKey = generatePrivateKey();
  const account = privateKeyToAccount(privateKey);
  const deviceId = randomUUID();
  const deviceSecret = randomBytes(32).toString("base64url");

  getDb()
    .prepare(
      `INSERT INTO cc_devices (id, device_secret_hash, display_name, address, private_key, is_dev, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)`,
    )
    .run(deviceId, hashSecret(deviceSecret), name, account.address, privateKey, nowIso());

  return {
    ok: true,
    deviceId,
    deviceSecret,
    displayName: name,
    address: account.address,
    privateKey,
    note: "Store deviceSecret + privateKey on this device. Export anytime with /api/ciphercheck/device/export. FHE.rand will seat fair matches on Sepolia.",
  };
}

export function authenticateDevice(
  deviceId: string,
  deviceSecret: string,
): { ok: true; device: DeviceRow } | { ok: false; error: string; status: number } {
  const row = getDb().prepare("SELECT * FROM cc_devices WHERE id = ?").get(deviceId) as DeviceRow | undefined;
  if (!row) return { ok: false, error: "Unknown device.", status: 401 };
  if (!secretsEqual(deviceSecret, row.device_secret_hash)) {
    return { ok: false, error: "Bad device secret.", status: 401 };
  }
  return { ok: true, device: row };
}

export function getDevicePublic(deviceId: string): DevicePublic | null {
  const row = getDb().prepare("SELECT * FROM cc_devices WHERE id = ?").get(deviceId) as DeviceRow | undefined;
  if (!row) return null;
  return {
    deviceId: row.id,
    displayName: row.display_name,
    address: row.address as `0x${string}`,
    isDev: row.is_dev === 1,
  };
}

/** Export private key after proving device secret (local SQLite prototype). */
export function exportPrivateKey(
  deviceId: string,
  deviceSecret: string,
):
  | { ok: true; address: `0x${string}`; privateKey: `0x${string}`; displayName: string }
  | { ok: false; error: string; status: number } {
  const auth = authenticateDevice(deviceId, deviceSecret);
  if (!auth.ok) return auth;
  if (auth.device.is_dev === 1) {
    return { ok: false, error: "Dev wallet export is disabled.", status: 403 };
  }
  return {
    ok: true,
    address: auth.device.address as `0x${string}`,
    privateKey: auth.device.private_key as `0x${string}`,
    displayName: auth.device.display_name,
  };
}

export function renameDevice(
  deviceId: string,
  deviceSecret: string,
  displayName: string,
): { ok: true; displayName: string } | { ok: false; error: string; status: number } {
  const auth = authenticateDevice(deviceId, deviceSecret);
  if (!auth.ok) return auth;
  const name = normalizeName(displayName);
  if (!name) return { ok: false, error: "Invalid name.", status: 400 };
  getDb().prepare("UPDATE cc_devices SET display_name = ? WHERE id = ?").run(name, deviceId);
  return { ok: true, displayName: name };
}

/**
 * Persistent CPU / house wallet ("Computer"). Used when you play vs PC.
 * Same address every boot once created in this SQLite file.
 */
export function ensureDevWallet(): DevicePublic {
  const existing = getDb()
    .prepare("SELECT * FROM cc_devices WHERE is_dev = 1 LIMIT 1")
    .get() as DeviceRow | undefined;
  if (existing) {
    return {
      deviceId: existing.id,
      displayName: existing.display_name,
      address: existing.address as `0x${string}`,
      isDev: true,
    };
  }

  const privateKey = generatePrivateKey();
  const account = privateKeyToAccount(privateKey);
  const deviceId = randomUUID();
  const deviceSecret = randomBytes(32).toString("base64url");
  getDb()
    .prepare(
      `INSERT INTO cc_devices (id, device_secret_hash, display_name, address, private_key, is_dev, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
    )
    .run(deviceId, hashSecret(deviceSecret), DEV_NAME, account.address, privateKey, nowIso());

  return {
    deviceId,
    displayName: DEV_NAME,
    address: account.address,
    isDev: true,
  };
}

export function readDeviceAuth(headers: Headers):
  | { ok: true; deviceId: string; deviceSecret: string }
  | { ok: false; error: string; status: number } {
  const deviceId = headers.get("x-device-id");
  const deviceSecret = headers.get("x-device-secret");
  if (!deviceId || !deviceSecret) {
    return { ok: false, error: "Missing x-device-id or x-device-secret.", status: 401 };
  }
  return { ok: true, deviceId, deviceSecret };
}
