import { createHmac, randomUUID } from "node:crypto";
import { getAddress, type Address, type Hash } from "viem";
import { isSeedHex, pong, snake, sudoku, tetris, type SeedHex } from "@skill-arena/engine";
import { seedrushVaultAbi } from "../lib/vault-abi";
import { ARENA_GAMES, GAME_ID, dayLabel, type PaidRunEntry, type VaultView } from "../lib/vault";
import type { ArenaGame } from "../lib/scores";
import { chainNow, chainToday, operatorWallet, readEntry, readEntryFee, readFeeBps, readVault, type ServerChain } from "./chain";
import { getDb } from "./db";
import { replayRun } from "./free-runs";

/** Real-time length of one ranked run, plus slack for loading and the network. */
const RUN_MS: Record<ArenaGame, number> = {
  blockfall: (tetris.RUN_TICKS / tetris.TICKS_PER_SECOND) * 1000,
  paddle: (pong.RUN_TICKS / pong.TICKS_PER_SECOND) * 1000,
  sudoku: (sudoku.MAX_TICKS / sudoku.TICKS_PER_SECOND) * 1000,
  snake: (snake.MAX_TICKS / snake.TICKS_PER_SECOND) * 1000,
};
const TICKET_GRACE_MS = 90_000;
const PACING_SLACK_MS = 3_000;
const HISTORY_DAYS = 7;
const BOARD_LIMIT = 100;

type Failure = { ok: false; status: number; error: string };

/**
 * The secret seed every paid entrant shares for one game on one day. It is derived from
 * SEED_SECRET, handed out only with a ticket, and can be published once the day settles.
 */
export function paidSeed(game: ArenaGame, day: number): SeedHex | null {
  const secret = process.env.SEED_SECRET;
  if (!secret || secret.length < 32) return null;
  const seed = createHmac("sha256", secret).update(`seedrush:paid:${game}:${day}`).digest("hex");
  return isSeedHex(seed) ? seed : null;
}

interface TicketRow {
  id: string;
  game: string;
  day: number;
  wallet: string;
  issued_at: number;
  expires_at: number;
  consumed_at: number | null;
}

export interface IssuedTicket {
  readonly ticket: string;
  readonly game: ArenaGame;
  readonly day: number;
  readonly seed: SeedHex;
  readonly issuedAt: number;
  readonly expiresAt: number;
}

/** Hands out today's seed to a wallet that has paid today's entry on chain. One ticket per day. */
export async function issueTicket(chain: ServerChain, wallet: Address, game: ArenaGame, now = Date.now()): Promise<{ ok: true; value: IssuedTicket } | Failure> {
  const day = await chainToday(chain);
  const seed = paidSeed(game, day);
  if (!seed) return { ok: false, status: 503, error: "Paid play is not configured on this server." };
  const entry = await readEntry(chain, game, day, wallet);
  if (!entry.entered) return { ok: false, status: 402, error: "Pay today's entry first." };

  const db = getDb();
  const existing = db.prepare("SELECT * FROM paid_tickets WHERE game = ? AND day = ? AND wallet = ?").get(game, day, wallet) as TicketRow | undefined;
  if (existing) {
    if (existing.consumed_at !== null) return { ok: false, status: 409, error: "You already played today's ranked run." };
    if (existing.expires_at < now) return { ok: false, status: 409, error: "Your ranked run for today timed out." };
    return { ok: true, value: { ticket: existing.id, game, day, seed, issuedAt: existing.issued_at, expiresAt: existing.expires_at } };
  }
  const ticket = randomUUID();
  const expiresAt = now + RUN_MS[game] + TICKET_GRACE_MS;
  db.prepare("INSERT INTO paid_tickets (id, game, day, wallet, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").run(ticket, game, day, wallet, now, expiresAt);
  return { ok: true, value: { ticket, game, day, seed, issuedAt: now, expiresAt } };
}

export interface PaidVerdict {
  readonly status: "verified" | "rejected";
  readonly reason: string | null;
  readonly score: number;
  readonly hash: string;
  readonly rank: number | null;
  readonly day: number;
}

/**
 * Scores the one ranked run on a ticket. The ticket is spent on the first submission
 * whatever the outcome, so a player cannot try again with a better log.
 */
export function finishPaidRun(
  wallet: Address,
  ticketId: string,
  log: unknown,
  claim: { readonly score: number; readonly hash: string },
  now = Date.now(),
): { ok: true; value: PaidVerdict } | Failure {
  const db = getDb();
  const ticket = db.prepare("SELECT * FROM paid_tickets WHERE id = ?").get(ticketId) as TicketRow | undefined;
  if (!ticket || getAddress(ticket.wallet) !== wallet) return { ok: false, status: 404, error: "Ticket not found." };
  const game = ARENA_GAMES.find((g) => g === ticket.game);
  if (!game) return { ok: false, status: 500, error: "Ticket has an unknown game." };
  const spent = db.prepare("UPDATE paid_tickets SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL").run(now, ticketId);
  if (spent.changes !== 1) return { ok: false, status: 409, error: "This ranked run was already submitted." };

  let reason: string | null = null;
  let score = 0;
  let stat = 0;
  let hash = claim.hash;
  const seed = paidSeed(game, ticket.day);
  if (!seed) reason = "Paid play is not configured on this server.";
  else if (now > ticket.expires_at) reason = "The run arrived after its time limit.";
  else {
    const replay = replayRun(game, seed, log, claim);
    if (!replay.ok) reason = replay.error;
    else if ((replay.value.ticks * 1000) / 60 > now - ticket.issued_at + PACING_SLACK_MS) reason = "The run finished faster than real time.";
    else {
      score = replay.value.score;
      stat = replay.value.lines;
      hash = replay.value.hash;
    }
  }
  const status = reason === null ? "verified" : "rejected";
  const finishedAt = new Date(now).toISOString();
  db.prepare(
    `INSERT INTO paid_runs (ticket_id, game, day, wallet, status, reason, score, stat, hash, log, finished_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(ticketId, game, ticket.day, wallet, status, reason, score, stat, hash, JSON.stringify(log ?? null), finishedAt);

  let rank: number | null = null;
  if (status === "verified") {
    const row = db
      .prepare(
        `SELECT COUNT(*) + 1 AS rank FROM paid_runs
         WHERE game = ? AND day = ? AND status = 'verified'
           AND (score > ? OR (score = ? AND finished_at < ?) OR (score = ? AND finished_at = ? AND ticket_id < ?))`,
      )
      .get(game, ticket.day, score, score, finishedAt, score, finishedAt, ticketId) as { rank: number };
    rank = row.rank;
  }
  return { ok: true, value: { status, reason, score, hash, rank, day: ticket.day } };
}

function rankedRuns(game: ArenaGame, day: number, limit: number): PaidRunEntry[] {
  const rows = getDb()
    .prepare(
      `SELECT wallet, score, stat, finished_at, hash FROM paid_runs
       WHERE game = ? AND day = ? AND status = 'verified'
       ORDER BY score DESC, finished_at ASC, ticket_id ASC LIMIT ?`,
    )
    .all(game, day, limit) as { wallet: string; score: number; stat: number; finished_at: string; hash: string }[];
  return rows.map((r) => ({ wallet: r.wallet, score: r.score, stat: r.stat, finishedAt: r.finished_at, hash: r.hash }));
}

export function listPaidRuns(game: ArenaGame, day: number): PaidRunEntry[] {
  return rankedRuns(game, day, BOARD_LIMIT);
}

/** A ticket that is still open and unexpired counts as unplayed, so a reloaded run can resume. */
function yourRun(game: ArenaGame, day: number, wallet: Address, now: number): { played: boolean; score: number | null } {
  const ticket = getDb()
    .prepare("SELECT consumed_at, expires_at FROM paid_tickets WHERE game = ? AND day = ? AND wallet = ?")
    .get(game, day, wallet) as { consumed_at: number | null; expires_at: number } | undefined;
  const run = getDb().prepare("SELECT status, score FROM paid_runs WHERE game = ? AND day = ? AND wallet = ?").get(game, day, wallet) as
    | { status: string; score: number }
    | undefined;
  const played = Boolean(ticket && (ticket.consumed_at !== null || ticket.expires_at < now));
  return { played, score: run && run.status === "verified" ? run.score : null };
}

export interface VaultsSnapshot {
  readonly today: number;
  readonly chainTime: number;
  readonly chainId: number;
  readonly vault: Address;
  readonly feeBps: number;
  readonly entryFees: Record<ArenaGame, string>;
  readonly vaults: VaultView[];
}

/** Today's vault for each game plus the last week of vaults that had entries. */
export async function vaultsSnapshot(chain: ServerChain, wallet: Address | null, now = Date.now()): Promise<VaultsSnapshot> {
  const [today, chainTime, feeBps, ...fees] = await Promise.all([
    chainToday(chain),
    chainNow(chain),
    readFeeBps(chain),
    ...ARENA_GAMES.map((g) => readEntryFee(chain, g)),
  ]);
  const keys: { game: ArenaGame; day: number }[] = [];
  for (const game of ARENA_GAMES) {
    for (let back = 0; back < HISTORY_DAYS; back++) keys.push({ game, day: today - back });
  }
  const raw = await Promise.all(keys.map((k) => readVault(chain, k.game, k.day)));
  const kept = keys.map((k, i) => ({ ...k, v: raw[i]! })).filter((x) => x.day === today || x.v.entries > 0);
  const yours = wallet ? await Promise.all(kept.map((x) => readEntry(chain, x.game, x.day, wallet))) : [];

  const vaults = kept.map((x, i): VaultView => {
    const entryFee = x.v.entries > 0 ? x.v.entryFee : fees[ARENA_GAMES.indexOf(x.game)]!;
    const winners = x.v.winners
      .map((w, place) => ({ place, wallet: w, prize: x.v.prizes[place]!.toString(), claimed: (x.v.claimedMask & (1 << place)) !== 0 }))
      .filter((w) => !/^0x0{40}$/i.test(w.wallet));
    const entry = yours[i];
    const run = wallet ? yourRun(x.game, x.day, wallet, now) : null;
    return {
      game: x.game,
      day: x.day,
      date: dayLabel(x.day),
      status: x.v.status,
      entryFee: entryFee.toString(),
      pool: x.v.pool.toString(),
      entries: x.v.entries,
      feeBps: x.v.entries > 0 ? x.v.feeBps : feeBps,
      claimsOpenAt: x.v.claimsOpenAt,
      winners,
      you: entry && run ? { entered: entry.entered, refunded: entry.refunded, played: run.played, score: run.score } : null,
    };
  });
  return {
    today,
    chainTime,
    chainId: chain.chain.id,
    vault: chain.vault,
    feeBps,
    entryFees: Object.fromEntries(ARENA_GAMES.map((g, i) => [g, fees[i]!.toString()])) as Record<ArenaGame, string>,
    vaults,
  };
}

export interface SettlementAction {
  readonly game: ArenaGame;
  readonly day: number;
  readonly action: "results" | "cancel" | "wait" | "error";
  readonly detail: string;
  readonly tx?: Hash;
}

/**
 * Settles every finished day that is still open: posts the top three verified wallets,
 * or cancels the vault (so entrants can refund) when it has too few entries or no
 * verified runs. Days with a ranked run still in progress wait for the next pass.
 */
export async function settleFinishedDays(chain: ServerChain, now = Date.now()): Promise<SettlementAction[]> {
  const wallet = operatorWallet(chain);
  if (!wallet) throw new Error("OPERATOR_PRIVATE_KEY is not set.");
  const today = await chainToday(chain);
  const db = getDb();
  const actions: SettlementAction[] = [];

  for (const game of ARENA_GAMES) {
    for (let day = today - HISTORY_DAYS; day < today; day++) {
      const v = await readVault(chain, game, day);
      if (v.entries === 0 || v.status !== "open") continue;
      const open = db
        .prepare("SELECT COUNT(*) AS n FROM paid_tickets WHERE game = ? AND day = ? AND consumed_at IS NULL AND expires_at > ?")
        .get(game, day, now) as { n: number };
      if (open.n > 0) {
        actions.push({ game, day, action: "wait", detail: `${open.n} ranked run(s) still in progress` });
        continue;
      }
      const top = rankedRuns(game, day, 3).map((r) => getAddress(r.wallet));
      try {
        let tx: Hash;
        let action: "results" | "cancel";
        if (v.entries < 2 || top.length === 0) {
          const { request } = await chain.client.simulateContract({
            account: wallet.account,
            address: chain.vault,
            abi: seedrushVaultAbi,
            functionName: "cancel",
            args: [GAME_ID[game], day],
          });
          tx = await wallet.writeContract(request);
          action = "cancel";
        } else {
          const { request } = await chain.client.simulateContract({
            account: wallet.account,
            address: chain.vault,
            abi: seedrushVaultAbi,
            functionName: "submitResults",
            args: [GAME_ID[game], day, top],
          });
          tx = await wallet.writeContract(request);
          action = "results";
        }
        const receipt = await chain.client.waitForTransactionReceipt({ hash: tx });
        if (receipt.status !== "success") throw new Error(`transaction ${tx} reverted`);
        db.prepare("INSERT INTO vault_settlements (game, day, action, tx_hash, winners, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
          game,
          day,
          action,
          tx,
          JSON.stringify(top),
          new Date(now).toISOString(),
        );
        actions.push({ game, day, action, detail: action === "results" ? `winners ${top.join(", ")}` : "refunds open", tx });
      } catch (error) {
        actions.push({ game, day, action: "error", detail: error instanceof Error ? error.message.split("\n")[0]! : String(error) });
      }
    }
  }
  return actions;
}
