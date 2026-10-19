import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const globalForDb = globalThis as unknown as { skillArenaDb?: DatabaseSync };

/**
 * Free-play scores, wallet sessions and paid runs live in one SQLite file next to the
 * Next.js app so `pnpm dev` needs no separate database. Money itself stays in the contract.
 */
export function getDb(): DatabaseSync {
  const existing = globalForDb.skillArenaDb;
  if (existing) {
    ensureGameColumn(existing);
    ensurePaidTables(existing);
    return existing;
  }
  const dir = join(process.cwd(), "data");
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, "free-runs.sqlite"), { timeout: 5_000 });
  db.exec("PRAGMA journal_mode = WAL");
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
  globalForDb.skillArenaDb = db;
  return db;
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
  const names = cols.map((col) => (typeof col === "object" && col !== null && "name" in col && typeof col.name === "string" ? col.name : ""));
  if (!names.includes("game")) db.exec("ALTER TABLE free_runs ADD COLUMN game TEXT NOT NULL DEFAULT 'blockfall'");
  db.exec("CREATE INDEX IF NOT EXISTS free_runs_board ON free_runs (challenge, day, score DESC, played_at ASC, id ASC)");
  db.exec("CREATE INDEX IF NOT EXISTS free_runs_proof ON free_runs (name, seed, hash, challenge)");
  db.exec("CREATE INDEX IF NOT EXISTS free_runs_game ON free_runs (game, challenge, day, score DESC, played_at ASC, id ASC)");
}
