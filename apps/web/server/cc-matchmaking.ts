import { randomUUID } from "node:crypto";
import { publishCc } from "./cc-bus";
import { authenticateDevice } from "./cc-identity";
import { createMatchedPvp } from "./ciphercheck-match";
import { getDb } from "./db";

const QUEUE_STALE_MS = 120_000;

type QueueRow = {
  id: string;
  device_id: string;
  status: "waiting" | "matched" | "cancelled";
  match_id: string | null;
  seat_token: string | null;
  role: string | null;
  created_at: string;
  updated_at: string;
};

function nowIso(): string {
  return new Date().toISOString();
}

/** Enqueue for random online PvP. Worker pairs two waiting devices. */
export function enqueueRandom(deviceId: string, deviceSecret: string):
  | { ok: true; queueId: string; status: "waiting" | "matched"; matchId?: string; seatToken?: string; role?: string }
  | { ok: false; error: string; status: number } {
  const auth = authenticateDevice(deviceId, deviceSecret);
  if (!auth.ok) return auth;
  if (auth.device.is_dev === 1) return { ok: false, error: "Dev wallet cannot queue.", status: 403 };

  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM cc_queue WHERE device_id = ? AND status = 'waiting'")
    .get(deviceId) as QueueRow | undefined;
  if (existing) {
    return { ok: true, queueId: existing.id, status: "waiting" };
  }

  // If already matched recently and still active, return that
  const recent = db
    .prepare(
      `SELECT * FROM cc_queue WHERE device_id = ? AND status = 'matched' AND match_id IS NOT NULL
       ORDER BY updated_at DESC LIMIT 1`,
    )
    .get(deviceId) as QueueRow | undefined;
  if (recent?.match_id && recent.seat_token) {
    const match = db.prepare("SELECT status FROM cc_matches WHERE id = ?").get(recent.match_id) as
      | { status: string }
      | undefined;
    if (match && match.status !== "finished") {
      const out: {
        ok: true;
        queueId: string;
        status: "matched";
        matchId: string;
        seatToken: string;
        role?: string;
      } = {
        ok: true,
        queueId: recent.id,
        status: "matched",
        matchId: recent.match_id,
        seatToken: recent.seat_token,
      };
      if (recent.role) out.role = recent.role;
      return out;
    }
  }

  const queueId = randomUUID();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO cc_queue (id, device_id, status, match_id, seat_token, role, created_at, updated_at)
     VALUES (?, ?, 'waiting', NULL, NULL, NULL, ?, ?)`,
  ).run(queueId, deviceId, ts, ts);

  publishCc({ type: "queue", deviceId, status: "waiting" });
  // Opportunistic pair in-process (worker also does this)
  pairWaitingPlayers();

  const refreshed = db.prepare("SELECT * FROM cc_queue WHERE id = ?").get(queueId) as QueueRow;
  if (refreshed.status === "matched" && refreshed.match_id && refreshed.seat_token) {
    const out: {
      ok: true;
      queueId: string;
      status: "matched";
      matchId: string;
      seatToken: string;
      role?: string;
    } = {
      ok: true,
      queueId,
      status: "matched",
      matchId: refreshed.match_id,
      seatToken: refreshed.seat_token,
    };
    if (refreshed.role) out.role = refreshed.role;
    return out;
  }
  return { ok: true, queueId, status: "waiting" };
}

export function cancelQueue(deviceId: string, deviceSecret: string):
  | { ok: true }
  | { ok: false; error: string; status: number } {
  const auth = authenticateDevice(deviceId, deviceSecret);
  if (!auth.ok) return auth;
  getDb()
    .prepare(
      `UPDATE cc_queue SET status = 'cancelled', updated_at = ? WHERE device_id = ? AND status = 'waiting'`,
    )
    .run(nowIso(), deviceId);
  publishCc({ type: "queue", deviceId, status: "cancelled" });
  return { ok: true };
}

export function queueStatus(deviceId: string, deviceSecret: string):
  | {
      ok: true;
      waiting: boolean;
      matchId: string | null;
      seatToken: string | null;
      role: string | null;
    }
  | { ok: false; error: string; status: number } {
  const auth = authenticateDevice(deviceId, deviceSecret);
  if (!auth.ok) return auth;
  const waiting = getDb()
    .prepare("SELECT * FROM cc_queue WHERE device_id = ? AND status = 'waiting'")
    .get(deviceId) as QueueRow | undefined;
  if (waiting) {
    return { ok: true, waiting: true, matchId: null, seatToken: null, role: null };
  }
  const matched = getDb()
    .prepare(
      `SELECT * FROM cc_queue WHERE device_id = ? AND status = 'matched' ORDER BY updated_at DESC LIMIT 1`,
    )
    .get(deviceId) as QueueRow | undefined;
  return {
    ok: true,
    waiting: false,
    matchId: matched?.match_id ?? null,
    seatToken: matched?.seat_token ?? null,
    role: matched?.role ?? null,
  };
}

/** Pair FIFO waiting players two at a time. Returns number of matches created. */
export function pairWaitingPlayers(): number {
  const db = getDb();
  const waiting = db
    .prepare(`SELECT * FROM cc_queue WHERE status = 'waiting' ORDER BY created_at ASC LIMIT 32`)
    .all() as QueueRow[];

  let created = 0;
  for (let i = 0; i + 1 < waiting.length; i += 2) {
    const a = waiting[i]!;
    const b = waiting[i + 1]!;
    if (a.device_id === b.device_id) continue;

    try {
      const matched = createMatchedPvp(a.device_id, b.device_id);
      const ts = nowIso();
      for (const seat of matched.seats) {
        const qid = seat.deviceId === a.device_id ? a.id : b.id;
        db.prepare(
          `UPDATE cc_queue SET status = 'matched', match_id = ?, seat_token = ?, role = ?, updated_at = ?
           WHERE id = ? AND status = 'waiting'`,
        ).run(matched.matchId, seat.seatToken, seat.role, ts, qid);
        publishCc({
          type: "queue",
          deviceId: seat.deviceId,
          matchId: matched.matchId,
          status: "matched",
        });
      }
      created += 1;
    } catch {
      /* skip pair on error */
    }
  }
  return created;
}

/** Cancel waiting entries older than QUEUE_STALE_MS. */
export function expireStaleQueue(now = Date.now()): number {
  const cutoff = new Date(now - QUEUE_STALE_MS).toISOString();
  const rows = getDb()
    .prepare(`SELECT id, device_id FROM cc_queue WHERE status = 'waiting' AND created_at < ?`)
    .all(cutoff) as Array<{ id: string; device_id: string }>;
  const ts = nowIso();
  for (const row of rows) {
    getDb().prepare(`UPDATE cc_queue SET status = 'cancelled', updated_at = ? WHERE id = ?`).run(ts, row.id);
    publishCc({ type: "queue", deviceId: row.device_id, status: "cancelled" });
  }
  return rows.length;
}

/** One worker tick: pair + expire. */
export function workerTick(): { paired: number; expired: number } {
  const expired = expireStaleQueue();
  const paired = pairWaitingPlayers();
  return { paired, expired };
}
