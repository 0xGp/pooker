import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { ciphercheck } from "@skill-arena/engine";
import { publishCc } from "./cc-bus";
import { authenticateDevice, ensureDevWallet } from "./cc-identity";
import { getDb } from "./db";

type Move = ciphercheck.Move;
type Side = ciphercheck.Side;
type Winner = ciphercheck.Winner;
type MatchEngine = ReturnType<typeof ciphercheck.CiphercheckMatch.start>;
const { CiphercheckMatch, GLIMPSE_COST } = ciphercheck;

export type MatchMode = "pvp" | "cpu";
export type SeatRole = "p1" | "p2" | "guest";
export type MatchStatus = "lobby" | "active" | "finished";

type MatchRow = {
  id: string;
  mode: MatchMode;
  status: MatchStatus;
  turn: Side;
  winner: string | null;
  must_continue: number | null;
  cells_b64: string;
  peek_player: number;
  peek_cpu: number;
  last_glimpse: string | null;
  move_n: number;
  seat_seed: number | null;
  created_at: string;
  updated_at: string;
};

type SeatRow = {
  id: string;
  match_id: string;
  role: SeatRole;
  display_name: string;
  seat_token: string;
  device_id: string | null;
  is_cpu: number;
  joined_at: string;
};

function nowIso(): string {
  return new Date().toISOString();
}

function token(): string {
  return randomBytes(24).toString("base64url");
}

function cellsToB64(cells: Uint8Array): string {
  return Buffer.from(cells).toString("base64");
}

function b64ToCells(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, "base64"));
}

function sideFromSeat(role: SeatRole): Side | null {
  if (role === "p1") return "player";
  if (role === "p2") return "cpu";
  return null;
}

function loadMatch(id: string): MatchRow | null {
  const row = getDb().prepare("SELECT * FROM cc_matches WHERE id = ?").get(id) as MatchRow | undefined;
  return row ?? null;
}

function lastMovesFromDb(matchId: string): Record<Side, { from: number; to: number; capture: number | null } | null> {
  const rows = getDb()
    .prepare(
      `SELECT seat_role, from_idx, to_idx, capture_idx FROM cc_moves WHERE match_id = ? ORDER BY move_n DESC LIMIT 40`,
    )
    .all(matchId) as Array<{
    seat_role: string;
    from_idx: number;
    to_idx: number;
    capture_idx: number | null;
  }>;
  const out: Record<Side, { from: number; to: number; capture: number | null } | null> = {
    player: null,
    cpu: null,
  };
  for (const r of rows) {
    const side: Side = r.seat_role === "p1" ? "player" : "cpu";
    if (out[side]) continue;
    out[side] = { from: r.from_idx, to: r.to_idx, capture: r.capture_idx };
    if (out.player && out.cpu) break;
  }
  return out;
}

function hydrate(row: MatchRow): MatchEngine {
  const lastMove = lastMovesFromDb(row.id);
  const peekCells: Record<Side, number[]> = { player: [], cpu: [] };
  if (row.peek_player > 0 && lastMove.cpu) {
    peekCells.player = [lastMove.cpu.from, lastMove.cpu.to, ...(lastMove.cpu.capture !== null ? [lastMove.cpu.capture] : [])];
  }
  if (row.peek_cpu > 0 && lastMove.player) {
    peekCells.cpu = [
      lastMove.player.from,
      lastMove.player.to,
      ...(lastMove.player.capture !== null ? [lastMove.player.capture] : []),
    ];
  }
  return CiphercheckMatch.hydrate({
    cells: b64ToCells(row.cells_b64),
    turn: row.turn,
    winner: (row.winner as Winner) ?? null,
    mustContinue: row.must_continue,
    peekLeft: { player: row.peek_player, cpu: row.peek_cpu },
    lastGlimpse: (row.last_glimpse as Side | null) ?? null,
    lastMove,
    peekCells,
  });
}

function persist(row: MatchRow, match: MatchEngine, moveN = row.move_n): void {
  const snap = match.toSnapshot();
  const status: MatchStatus = snap.winner ? "finished" : "active";
  getDb()
    .prepare(
      `UPDATE cc_matches SET
        status = ?, turn = ?, winner = ?, must_continue = ?,
        cells_b64 = ?, peek_player = ?, peek_cpu = ?, last_glimpse = ?,
        move_n = ?, updated_at = ?
      WHERE id = ?`,
    )
    .run(
      status,
      snap.turn,
      snap.winner,
      snap.mustContinue,
      cellsToB64(snap.cells),
      snap.peekLeft.player,
      snap.peekLeft.cpu,
      snap.lastGlimpse,
      moveN,
      nowIso(),
      row.id,
    );
  publishCc({ type: "match", matchId: row.id, moveN });
}

function findSeatByToken(matchId: string, seatToken: string): SeatRow | null {
  const row = getDb()
    .prepare("SELECT * FROM cc_seats WHERE match_id = ? AND seat_token = ?")
    .get(matchId, seatToken) as SeatRow | undefined;
  return row ?? null;
}

function publicSeat(s: SeatRow): {
  role: SeatRole;
  displayName: string;
  isCpu: boolean;
  deviceId: string | null;
} {
  return {
    role: s.role,
    displayName: s.display_name,
    isCpu: s.is_cpu === 1,
    deviceId: s.device_id,
  };
}

function viewForSeat(match: MatchEngine, role: SeatRole): number[] {
  if (role === "guest") return Array.from(match.visibleForGuest());
  const side = sideFromSeat(role)!;
  return Array.from(match.visibleFor(side));
}

function requireDevice(
  deviceId: string,
  deviceSecret: string,
): { ok: true; deviceId: string; displayName: string } | { ok: false; error: string; status: number } {
  const auth = authenticateDevice(deviceId, deviceSecret);
  if (!auth.ok) return auth;
  return { ok: true, deviceId: auth.device.id, displayName: auth.device.display_name };
}

/** Create PvP lobby or CPU match. CPU seats the house/dev wallet as P2. */
export function createMatch(input: {
  mode: MatchMode;
  deviceId: string;
  deviceSecret: string;
}):
  | {
      ok: true;
      matchId: string;
      seatToken: string;
      role: SeatRole;
      mode: MatchMode;
      status: MatchStatus;
      seatSeed: number | null;
      devWallet: { address: string; displayName: string } | null;
    }
  | { ok: false; error: string; status: number } {
  const auth = requireDevice(input.deviceId, input.deviceSecret);
  if (!auth.ok) return auth;

  const match = CiphercheckMatch.start();
  const snap = match.toSnapshot();
  const matchId = randomUUID();
  const seatToken = token();
  const ts = nowIso();
  const seatSeed = input.mode === "pvp" ? randomInt(0, 2 ** 31 - 1) : null;
  const db = getDb();

  db.prepare(
    `INSERT INTO cc_matches (
      id, mode, status, turn, winner, must_continue, cells_b64,
      peek_player, peek_cpu, last_glimpse, move_n, seat_seed, created_at, updated_at
    ) VALUES (?, ?, ?, ?, NULL, NULL, ?, 0, 0, NULL, 0, ?, ?, ?)`,
  ).run(
    matchId,
    input.mode,
    input.mode === "cpu" ? "active" : "lobby",
    snap.turn,
    cellsToB64(snap.cells),
    seatSeed,
    ts,
    ts,
  );

  db.prepare(
    `INSERT INTO cc_seats (id, match_id, role, display_name, seat_token, device_id, is_cpu, joined_at)
     VALUES (?, ?, 'p1', ?, ?, ?, 0, ?)`,
  ).run(randomUUID(), matchId, auth.displayName, seatToken, auth.deviceId, ts);

  let devWallet: { address: string; displayName: string } | null = null;
  if (input.mode === "cpu") {
    const dev = ensureDevWallet();
    db.prepare(
      `INSERT INTO cc_seats (id, match_id, role, display_name, seat_token, device_id, is_cpu, joined_at)
       VALUES (?, ?, 'p2', ?, ?, ?, 1, ?)`,
    ).run(randomUUID(), matchId, dev.displayName, token(), dev.deviceId, ts);
    devWallet = { address: dev.address, displayName: dev.displayName };
  }

  publishCc({ type: "match", matchId, moveN: 0 });
  return {
    ok: true,
    matchId,
    seatToken,
    role: "p1",
    mode: input.mode,
    status: input.mode === "cpu" ? "active" : "lobby",
    seatSeed,
    devWallet,
  };
}

/**
 * Pair two waiting devices into a PvP match.
 * seat_seed (CSPRNG now; FHE.rand on Sepolia) decides who is Gold (p1).
 */
export function createMatchedPvp(deviceA: string, deviceB: string): {
  matchId: string;
  seats: Array<{ deviceId: string; seatToken: string; role: SeatRole; displayName: string }>;
  seatSeed: number;
} {
  const db = getDb();
  const a = db.prepare("SELECT * FROM cc_devices WHERE id = ?").get(deviceA) as
    | { id: string; display_name: string }
    | undefined;
  const b = db.prepare("SELECT * FROM cc_devices WHERE id = ?").get(deviceB) as
    | { id: string; display_name: string }
    | undefined;
  if (!a || !b) throw new Error("device missing");

  const seatSeed = randomInt(0, 2 ** 31 - 1);
  const aIsP1 = seatSeed % 2 === 0;
  const p1 = aIsP1 ? a : b;
  const p2 = aIsP1 ? b : a;

  const match = CiphercheckMatch.start();
  const snap = match.toSnapshot();
  const matchId = randomUUID();
  const ts = nowIso();
  const t1 = token();
  const t2 = token();

  db.prepare(
    `INSERT INTO cc_matches (
      id, mode, status, turn, winner, must_continue, cells_b64,
      peek_player, peek_cpu, last_glimpse, move_n, seat_seed, created_at, updated_at
    ) VALUES (?, 'pvp', 'active', ?, NULL, NULL, ?, 0, 0, NULL, 0, ?, ?, ?)`,
  ).run(matchId, snap.turn, cellsToB64(snap.cells), seatSeed, ts, ts);

  db.prepare(
    `INSERT INTO cc_seats (id, match_id, role, display_name, seat_token, device_id, is_cpu, joined_at)
     VALUES (?, ?, 'p1', ?, ?, ?, 0, ?)`,
  ).run(randomUUID(), matchId, p1.display_name, t1, p1.id, ts);
  db.prepare(
    `INSERT INTO cc_seats (id, match_id, role, display_name, seat_token, device_id, is_cpu, joined_at)
     VALUES (?, ?, 'p2', ?, ?, ?, 0, ?)`,
  ).run(randomUUID(), matchId, p2.display_name, t2, p2.id, ts);

  publishCc({ type: "match", matchId, moveN: 0 });
  return {
    matchId,
    seatSeed,
    seats: [
      { deviceId: p1.id, seatToken: t1, role: "p1", displayName: p1.display_name },
      { deviceId: p2.id, seatToken: t2, role: "p2", displayName: p2.display_name },
    ],
  };
}

/** Live tables guests can bird’s-eye watch (active or lobby with seats). */
export function listLiveMatches(limit = 12): Array<{
  matchId: string;
  mode: MatchMode;
  status: MatchStatus;
  moveN: number;
  turn: Side;
}> {
  const rows = getDb()
    .prepare(
      `SELECT id, mode, status, move_n, turn FROM cc_matches
       WHERE status IN ('lobby', 'active')
       ORDER BY updated_at DESC LIMIT ?`,
    )
    .all(limit) as Array<{
    id: string;
    mode: MatchMode;
    status: MatchStatus;
    move_n: number;
    turn: Side;
  }>;
  return rows.map((r) => ({
    matchId: r.id,
    mode: r.mode,
    status: r.status,
    moveN: r.move_n,
    turn: r.turn,
  }));
}

/** Pick a random live match and seat the device as guest (bird’s-eye). */
export function watchRandomLive(input: {
  deviceId: string;
  deviceSecret: string;
}):
  | { ok: true; matchId: string; seatToken: string; role: "guest"; status: MatchStatus }
  | { ok: false; error: string; status: number } {
  const live = listLiveMatches(24);
  if (live.length === 0) {
    return { ok: false, error: "No live matches right now. Try again soon.", status: 404 };
  }
  const pick = live[Math.floor(Math.random() * live.length)]!;
  const joined = joinMatch({
    matchId: pick.matchId,
    as: "guest",
    deviceId: input.deviceId,
    deviceSecret: input.deviceSecret,
  });
  if (!joined.ok) return joined;
  return {
    ok: true,
    matchId: pick.matchId,
    seatToken: joined.seatToken,
    role: "guest",
    status: joined.status,
  };
}

export function joinMatch(input: {
  matchId: string;
  as: "p2" | "guest";
  deviceId: string;
  deviceSecret: string;
}):
  | { ok: true; seatToken: string; role: SeatRole; status: MatchStatus }
  | { ok: false; error: string; status: number } {
  const auth = requireDevice(input.deviceId, input.deviceSecret);
  if (!auth.ok) return auth;

  const row = loadMatch(input.matchId);
  if (!row) return { ok: false, error: "Match not found.", status: 404 };
  if (row.status === "finished") return { ok: false, error: "Match already finished.", status: 409 };

  const db = getDb();
  const ts = nowIso();
  const seatToken = token();

  if (input.as === "p2") {
    if (row.mode !== "pvp") return { ok: false, error: "This match is vs computer.", status: 400 };
    const taken = db
      .prepare("SELECT id FROM cc_seats WHERE match_id = ? AND role = 'p2' AND is_cpu = 0")
      .get(input.matchId);
    if (taken) return { ok: false, error: "P2 seat is taken.", status: 409 };
    db.prepare(
      `INSERT INTO cc_seats (id, match_id, role, display_name, seat_token, device_id, is_cpu, joined_at)
       VALUES (?, ?, 'p2', ?, ?, ?, 0, ?)`,
    ).run(randomUUID(), input.matchId, auth.displayName, seatToken, auth.deviceId, ts);
    db.prepare(`UPDATE cc_matches SET status = 'active', updated_at = ? WHERE id = ?`).run(ts, input.matchId);
    publishCc({ type: "match", matchId: input.matchId, moveN: row.move_n });
    return { ok: true, seatToken, role: "p2", status: "active" };
  }

  db.prepare(
    `INSERT INTO cc_seats (id, match_id, role, display_name, seat_token, device_id, is_cpu, joined_at)
     VALUES (?, ?, 'guest', ?, ?, ?, 0, ?)`,
  ).run(randomUUID(), input.matchId, auth.displayName, seatToken, auth.deviceId, ts);
  publishCc({ type: "match", matchId: input.matchId, moveN: row.move_n });
  return { ok: true, seatToken, role: "guest", status: row.status };
}

export function getMatchView(
  matchId: string,
  seatToken: string,
):
  | {
      ok: true;
      matchId: string;
      mode: MatchMode;
      status: MatchStatus;
      role: SeatRole;
      turn: Side;
      winner: Winner;
      mustContinue: number | null;
      moveN: number;
      cells: number[];
      legalMoves: Move[];
      peekLeft: number;
      lastGlimpse: Side | null;
      glimpseCost: number;
      seats: ReturnType<typeof publicSeat>[];
      notify: string | null;
      seatSeed: number | null;
    }
  | { ok: false; error: string; status: number } {
  const row = loadMatch(matchId);
  if (!row) return { ok: false, error: "Match not found.", status: 404 };
  const seat = findSeatByToken(matchId, seatToken);
  if (!seat) return { ok: false, error: "Invalid seat token.", status: 401 };

  const match = hydrate(row);
  const side = sideFromSeat(seat.role);
  const seats = (
    getDb().prepare("SELECT * FROM cc_seats WHERE match_id = ? ORDER BY joined_at ASC").all(matchId) as SeatRow[]
  ).map(publicSeat);

  let notify: string | null = null;
  if (match.state.lastGlimpse) {
    notify = `${match.state.lastGlimpse === "player" ? "P1" : "P2"} paid to Peek the last move trail.`;
  }

  return {
    ok: true,
    matchId,
    mode: row.mode,
    status: row.status,
    role: seat.role,
    turn: match.state.turn,
    winner: match.state.winner,
    mustContinue: match.state.mustContinue,
    moveN: row.move_n,
    cells: viewForSeat(match, seat.role),
    legalMoves: side && row.status === "active" ? match.movesFor(side) : [],
    peekLeft: side ? match.state.peekLeft[side] : 0,
    lastGlimpse: match.state.lastGlimpse,
    glimpseCost: GLIMPSE_COST,
    seats,
    notify,
    seatSeed: row.seat_seed,
  };
}

export function applySeatMove(input: {
  matchId: string;
  seatToken: string;
  from: number;
  to: number;
  capture: number | null;
}):
  | { ok: true; view: ReturnType<typeof getMatchView> }
  | { ok: false; error: string; status: number } {
  const row = loadMatch(input.matchId);
  if (!row) return { ok: false, error: "Match not found.", status: 404 };
  if (row.status !== "active") return { ok: false, error: "Match is not active.", status: 409 };
  const seat = findSeatByToken(input.matchId, input.seatToken);
  if (!seat || seat.role === "guest") return { ok: false, error: "Guests cannot move.", status: 403 };
  if (seat.is_cpu) return { ok: false, error: "CPU seat cannot be driven by a client.", status: 403 };

  const side = sideFromSeat(seat.role)!;
  const match = hydrate(row);
  try {
    match.apply({ from: input.from, to: input.to, capture: input.capture }, side);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Illegal move.", status: 400 };
  }

  const moveN = row.move_n + 1;
  getDb()
    .prepare(
      `INSERT INTO cc_moves (match_id, seat_role, from_idx, to_idx, capture_idx, move_n, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(input.matchId, seat.role, input.from, input.to, input.capture, moveN, nowIso());

  if (row.mode === "cpu" && !match.state.winner && match.state.turn === "cpu") {
    const cpu = match.cpuMove();
    if (cpu) {
      const n2 = moveN + 1;
      getDb()
        .prepare(
          `INSERT INTO cc_moves (match_id, seat_role, from_idx, to_idx, capture_idx, move_n, created_at)
           VALUES (?, 'p2', ?, ?, ?, ?, ?)`,
        )
        .run(input.matchId, cpu.from, cpu.to, cpu.capture, n2, nowIso());
      persist({ ...row, status: "active" }, match, n2);
    } else {
      persist({ ...row, status: "active" }, match, moveN);
    }
  } else {
    persist({ ...row, status: "active" }, match, moveN);
  }

  return { ok: true, view: getMatchView(input.matchId, input.seatToken) };
}

export function castPeek(input: {
  matchId: string;
  seatToken: string;
}):
  | { ok: true; cost: number; notify: string; view: ReturnType<typeof getMatchView> }
  | { ok: false; error: string; status: number } {
  const row = loadMatch(input.matchId);
  if (!row) return { ok: false, error: "Match not found.", status: 404 };
  if (row.status !== "active") return { ok: false, error: "Match is not active.", status: 409 };
  const seat = findSeatByToken(input.matchId, input.seatToken);
  if (!seat || seat.role === "guest") return { ok: false, error: "Only seated players can Peek.", status: 403 };

  const side = sideFromSeat(seat.role)!;
  const match = hydrate(row);
  let result: { cost: number; notify: string };
  try {
    result = match.castGlimpse(side);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Cannot Peek.", status: 400 };
  }

  persist({ ...row, status: "active" }, match, row.move_n);
  getDb()
    .prepare(
      `INSERT INTO cc_money_intents (id, match_id, kind, from_seat, amount_mock, amount_cipher, meta_json, status, created_at)
       VALUES (?, ?, 'peek', ?, ?, NULL, ?, 'queued', ?)`,
    )
    .run(
      randomUUID(),
      input.matchId,
      seat.role,
      result.cost,
      JSON.stringify({ trail: true, notify: result.notify }),
      nowIso(),
    );

  return {
    ok: true,
    cost: result.cost,
    notify: result.notify,
    view: getMatchView(input.matchId, input.seatToken),
  };
}

export function queueStake(input: {
  matchId: string;
  seatToken: string;
  pick: Side;
  amountMock: number;
}):
  | { ok: true; intentId: string }
  | { ok: false; error: string; status: number } {
  const row = loadMatch(input.matchId);
  if (!row) return { ok: false, error: "Match not found.", status: 404 };
  if (row.status === "finished") return { ok: false, error: "Match finished.", status: 409 };
  const seat = findSeatByToken(input.matchId, input.seatToken);
  if (!seat) return { ok: false, error: "Invalid seat token.", status: 401 };
  if (!Number.isInteger(input.amountMock) || input.amountMock <= 0 || input.amountMock > 1_000_000) {
    return { ok: false, error: "Invalid stake amount.", status: 400 };
  }

  const intentId = randomUUID();
  getDb()
    .prepare(
      `INSERT INTO cc_money_intents (id, match_id, kind, from_seat, amount_mock, amount_cipher, meta_json, status, created_at)
       VALUES (?, ?, 'stake', ?, ?, NULL, ?, 'queued', ?)`,
    )
    .run(
      intentId,
      input.matchId,
      seat.role,
      input.amountMock,
      JSON.stringify({ pick: input.pick, note: "Encrypted amount on Sepolia later; hand stays sealed." }),
      nowIso(),
    );
  return { ok: true, intentId };
}

export function postChat(input: {
  matchId: string;
  seatToken: string;
  channel: "table" | "whisper" | "gallery";
  body: string;
  toSeat?: "p1" | "p2";
}):
  | { ok: true; messageId: number }
  | { ok: false; error: string; status: number } {
  const row = loadMatch(input.matchId);
  if (!row) return { ok: false, error: "Match not found.", status: 404 };
  const seat = findSeatByToken(input.matchId, input.seatToken);
  if (!seat) return { ok: false, error: "Invalid seat token.", status: 401 };

  const body = input.body.trim().slice(0, 280);
  if (!body) return { ok: false, error: "Empty message.", status: 400 };

  // Gallery = guest virtual-room chat. Players never post or read it.
  if (input.channel === "gallery") {
    if (seat.role !== "guest") {
      return { ok: false, error: "Only watchers use the gallery room.", status: 403 };
    }
  } else if (seat.role === "guest") {
    return { ok: false, error: "Watchers chat in the gallery room only.", status: 403 };
  }

  if (input.channel === "whisper") {
    if (!input.toSeat || input.toSeat === seat.role) {
      return { ok: false, error: "Whisper needs a peer seat.", status: 400 };
    }
  }

  const info = getDb()
    .prepare(
      `INSERT INTO cc_chat (match_id, channel, from_seat, to_seat, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.matchId,
      input.channel,
      seat.role,
      input.channel === "whisper" ? input.toSeat ?? null : null,
      body,
      nowIso(),
    );

  const messageId = Number(info.lastInsertRowid);
  publishCc({ type: "chat", matchId: input.matchId, messageId });
  return { ok: true, messageId };
}

export function listChat(
  matchId: string,
  seatToken: string,
  afterId = 0,
):
  | {
      ok: true;
      messages: Array<{
        id: number;
        channel: "table" | "whisper" | "gallery";
        fromSeat: string;
        toSeat: string | null;
        body: string;
        createdAt: string;
      }>;
    }
  | { ok: false; error: string; status: number } {
  const seat = findSeatByToken(matchId, seatToken);
  if (!seat) return { ok: false, error: "Invalid seat token.", status: 401 };

  const rows = getDb()
    .prepare(
      `SELECT id, channel, from_seat, to_seat, body, created_at
       FROM cc_chat WHERE match_id = ? AND id > ? ORDER BY id ASC LIMIT 200`,
    )
    .all(matchId, afterId) as Array<{
    id: number;
    channel: "table" | "whisper" | "gallery";
    from_seat: string;
    to_seat: string | null;
    body: string;
    created_at: string;
  }>;

  const messages = rows
    .filter((m) => {
      // Gallery: guests only — players never see the virtual room
      if (m.channel === "gallery") return seat.role === "guest";
      if (seat.role === "guest") {
        // Guests see table talk (public match) but not whispers
        return m.channel === "table";
      }
      if (m.channel === "table") return true;
      // whisper: only sender, recipient
      return m.from_seat === seat.role || m.to_seat === seat.role;
    })
    .map((m) => ({
      id: m.id,
      channel: m.channel,
      fromSeat: m.from_seat,
      toSeat: m.to_seat,
      body: m.body,
      createdAt: m.created_at,
    }));

  return { ok: true, messages };
}
