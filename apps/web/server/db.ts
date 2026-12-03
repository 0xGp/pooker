import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const globalForDb = globalThis as unknown as {
  skillArenaDb?: DatabaseSync | undefined;
  skillArenaDbPath?: string | undefined;
};

/**
 * Free-play scores, wallet sessions and Ciphercheck multiplayer live in one SQLite file.
 * Override path with `SKILL_ARENA_DB` (tests) or `openDb(path)`.
 * On Vercel/Lambda the app filesystem is read-only — use `/tmp` so Practice can write.
 */
function resolveDbPath(): string {
  const override = process.env.SKILL_ARENA_DB?.trim();
  if (override) return override;
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return join("/tmp", "skill-arena-free-runs.sqlite");
  }
  return join(process.cwd(), "data", "free-runs.sqlite");
}

export function getDb(): DatabaseSync {
  const path = resolveDbPath();
  if (globalForDb.skillArenaDbPath && globalForDb.skillArenaDbPath !== path) {
    closeDb();
  }
  const existing = globalForDb.skillArenaDb;
  if (existing) return existing;

  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 5_000 });
  // DELETE avoids extra WAL sidecar files that are awkward on ephemeral /tmp.
  db.exec(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
      ? "PRAGMA journal_mode = DELETE"
      : "PRAGMA journal_mode = WAL",
  );
  db.exec("PRAGMA foreign_keys = ON");
  bootstrap(db);
  globalForDb.skillArenaDb = db;
  globalForDb.skillArenaDbPath = path;
  return db;
}

/** Open a fresh DB at an absolute path (tests). Closes any previous handle. */
export function openDb(path: string): DatabaseSync {
  process.env.SKILL_ARENA_DB = path;
  closeDb();
  return getDb();
}

export function closeDb(): void {
  const existing = globalForDb.skillArenaDb;
  if (existing) {
    try {
      existing.close();
    } catch {
      /* already closed */
    }
  }
  globalForDb.skillArenaDb = undefined;
  globalForDb.skillArenaDbPath = undefined;
}

function bootstrap(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS free_runs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      score INTEGER NOT NULL,
      lines INTEGER NOT NULL,
      pieces INTEGER NOT NULL,
      seed TEXT NOT NULL,
      challenge TEXT NOT NULL,
      day TEXT NOT NULL,
      played_at TEXT NOT NULL,
      hash TEXT NOT NULL,
      ruleset TEXT NOT NULL,
      game TEXT NOT NULL DEFAULT 'blockfall'
    )
  `);
  ensureGameColumn(db);
  ensurePaidTables(db);
  ensureCiphercheckTables(db);
}

/**
 * Ciphercheck multiplayer: devices/wallets, matches, seats, chat, queue, money intents.
 * Authoritative board stays server-side; clients only get fog views.
 */
function ensureCiphercheckTables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cc_devices (
      id TEXT PRIMARY KEY,
      device_secret_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      address TEXT NOT NULL UNIQUE,
      private_key TEXT NOT NULL,
      is_dev INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS cc_devices_address ON cc_devices (address);

    CREATE TABLE IF NOT EXISTS cc_matches (
      id TEXT PRIMARY KEY,
      mode TEXT NOT NULL CHECK (mode IN ('pvp', 'cpu')),
      status TEXT NOT NULL CHECK (status IN ('lobby', 'active', 'finished')),
      turn TEXT NOT NULL CHECK (turn IN ('player', 'cpu')),
      winner TEXT,
      must_continue INTEGER,
      cells_b64 TEXT NOT NULL,
      peek_player INTEGER NOT NULL DEFAULT 0,
      peek_cpu INTEGER NOT NULL DEFAULT 0,
      last_glimpse TEXT,
      move_n INTEGER NOT NULL DEFAULT 0,
      seat_seed INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cc_seats (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES cc_matches (id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('p1', 'p2', 'guest')),
      display_name TEXT NOT NULL,
      seat_token TEXT NOT NULL UNIQUE,
      device_id TEXT REFERENCES cc_devices (id),
      is_cpu INTEGER NOT NULL DEFAULT 0,
      guest_no INTEGER,
      last_seen_at TEXT,
      joined_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS cc_seats_match ON cc_seats (match_id, role);
    CREATE INDEX IF NOT EXISTS cc_seats_device ON cc_seats (device_id);

    CREATE TABLE IF NOT EXISTS cc_moves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL REFERENCES cc_matches (id) ON DELETE CASCADE,
      seat_role TEXT NOT NULL,
      from_idx INTEGER NOT NULL,
      to_idx INTEGER NOT NULL,
      capture_idx INTEGER,
      move_n INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS cc_moves_match ON cc_moves (match_id, move_n);

    CREATE TABLE IF NOT EXISTS cc_chat (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL REFERENCES cc_matches (id) ON DELETE CASCADE,
      channel TEXT NOT NULL CHECK (channel IN ('table', 'whisper', 'gallery')),
      from_seat TEXT NOT NULL,
      to_seat TEXT,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS cc_chat_match ON cc_chat (match_id, id);

    CREATE TABLE IF NOT EXISTS cc_money_intents (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL REFERENCES cc_matches (id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('peek', 'stake')),
      from_seat TEXT NOT NULL,
      amount_mock INTEGER NOT NULL,
      amount_cipher TEXT,
      meta_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS cc_money_match ON cc_money_intents (match_id, created_at);

    CREATE TABLE IF NOT EXISTS cc_queue (
      id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL REFERENCES cc_devices (id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('waiting', 'matched', 'cancelled')),
      match_id TEXT,
      seat_token TEXT,
      role TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS cc_queue_waiting ON cc_queue (status, created_at);
  `);

  ensureSeatDeviceColumn(db);
  ensureMatchSeatSeed(db);
  ensureGalleryChatChannel(db);
  ensureGuestSeatColumns(db);
}

/** Unique gallery ID (Guest #N) + presence heartbeat for bird’s-eye watchers. */
function ensureGuestSeatColumns(db: DatabaseSync): void {
  const cols = db.prepare("PRAGMA table_info(cc_seats)").all() as Array<{ name?: string }>;
  const names = cols.map((c) => c.name ?? "");
  if (!names.includes("guest_no")) {
    db.exec("ALTER TABLE cc_seats ADD COLUMN guest_no INTEGER");
  }
  if (!names.includes("last_seen_at")) {
    db.exec("ALTER TABLE cc_seats ADD COLUMN last_seen_at TEXT");
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS cc_seats_guest_no
      ON cc_seats (match_id, guest_no) WHERE guest_no IS NOT NULL
  `);
}

/** Allow guest-only gallery chat (players never see this channel). */
function ensureGalleryChatChannel(db: DatabaseSync): void {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='cc_chat'").get() as
    | { sql?: string }
    | undefined;
  const sql = row?.sql ?? "";
  if (!sql || sql.includes("'gallery'")) return;
  db.exec(`
    CREATE TABLE cc_chat_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id TEXT NOT NULL REFERENCES cc_matches (id) ON DELETE CASCADE,
      channel TEXT NOT NULL CHECK (channel IN ('table', 'whisper', 'gallery')),
      from_seat TEXT NOT NULL,
      to_seat TEXT,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    INSERT INTO cc_chat_new (id, match_id, channel, from_seat, to_seat, body, created_at)
      SELECT id, match_id, channel, from_seat, to_seat, body, created_at FROM cc_chat;
    DROP TABLE cc_chat;
    ALTER TABLE cc_chat_new RENAME TO cc_chat;
    CREATE INDEX IF NOT EXISTS cc_chat_match ON cc_chat (match_id, id);
  `);
}

function ensureSeatDeviceColumn(db: DatabaseSync): void {
  const cols = db.prepare("PRAGMA table_info(cc_seats)").all() as Array<{ name?: string }>;
  const names = cols.map((c) => c.name ?? "");
  if (!names.includes("device_id")) {
    db.exec("ALTER TABLE cc_seats ADD COLUMN device_id TEXT");
  }
}

function ensureMatchSeatSeed(db: DatabaseSync): void {
  const cols = db.prepare("PRAGMA table_info(cc_matches)").all() as Array<{ name?: string }>;
  const names = cols.map((c) => c.name ?? "");
  if (!names.includes("seat_seed")) {
    db.exec("ALTER TABLE cc_matches ADD COLUMN seat_seed INTEGER");
  }
}

function ensurePaidTables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS siwe_nonces (
      nonce TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      used_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      wallet TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS paid_tickets (
      id TEXT PRIMARY KEY,
      game TEXT NOT NULL,
      day INTEGER NOT NULL,
      wallet TEXT NOT NULL,
      issued_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      consumed_at INTEGER,
      UNIQUE (game, day, wallet)
    );
    CREATE TABLE IF NOT EXISTS paid_runs (
      ticket_id TEXT PRIMARY KEY REFERENCES paid_tickets (id),
      game TEXT NOT NULL,
      day INTEGER NOT NULL,
      wallet TEXT NOT NULL,
      status TEXT NOT NULL,
      reason TEXT,
      score INTEGER NOT NULL,
      stat INTEGER NOT NULL,
      hash TEXT NOT NULL,
      log TEXT NOT NULL,
      finished_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS paid_runs_board ON paid_runs (game, day, status, score DESC, finished_at ASC);
    CREATE TABLE IF NOT EXISTS vault_settlements (
      game TEXT NOT NULL,
      day INTEGER NOT NULL,
      action TEXT NOT NULL,
      tx_hash TEXT NOT NULL,
      winners TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (game, day, tx_hash)
    );
  `);
}

function ensureGameColumn(db: DatabaseSync): void {
  const cols = db.prepare("PRAGMA table_info(free_runs)").all();
  const names = cols.map((col) =>
    typeof col === "object" && col !== null && "name" in col && typeof col.name === "string" ? col.name : "",
  );
  if (!names.includes("game")) db.exec("ALTER TABLE free_runs ADD COLUMN game TEXT NOT NULL DEFAULT 'blockfall'");
  db.exec(
    "CREATE INDEX IF NOT EXISTS free_runs_board ON free_runs (challenge, day, score DESC, played_at ASC, id ASC)",
  );
  db.exec("CREATE INDEX IF NOT EXISTS free_runs_proof ON free_runs (name, seed, hash, challenge)");
  db.exec(
    "CREATE INDEX IF NOT EXISTS free_runs_game ON free_runs (game, challenge, day, score DESC, played_at ASC, id ASC)",
  );
}
