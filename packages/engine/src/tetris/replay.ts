import { parseSeedHex, type SeedHex } from "../seed";
import { KEY_COUNT, TetrisGame, type EndReason, type InputEvent, type Key } from "./game";
import { RUN_TICKS, TETRIS_RULESET_ID } from "./rules";

export const TETRIS_LOG_VERSION = 1;
/** Generous upper bound: ~33 key transitions per second for the whole run. */
export const MAX_EVENTS = 4000;
/** Each of the 7 keys can go down and up at most once per tick. */
export const MAX_EVENTS_PER_TICK = KEY_COUNT * 2;
/** Upper bound on the JSON size accepted from a client, checked before parsing. */
export const MAX_LOG_BYTES = 64 * 1024;

export interface TetrisRunLog {
  readonly v: typeof TETRIS_LOG_VERSION;
  readonly ruleset: typeof TETRIS_RULESET_ID;
  readonly events: readonly InputEvent[];
}

export interface TetrisRunResult {
  readonly score: number;
  readonly lines: number;
  readonly level: number;
  readonly pieces: number;
  readonly ticks: number;
  readonly endReason: EndReason;
  readonly hash: string;
}

export type Validation<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

/**
 * Structural and semantic validation of an untrusted log. A log is canonical:
 * ticks never decrease, a key only goes down when it is up (and vice versa),
 * and every tick is inside the run.
 */
export function validateTetrisLog(raw: unknown): Validation<TetrisRunLog> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("log must be an object");
  const obj = raw as Record<string, unknown>;
  if (obj.v !== TETRIS_LOG_VERSION) return fail("unsupported log version");
  if (obj.ruleset !== TETRIS_RULESET_ID) return fail("unsupported ruleset");
  const events = obj.events;
  if (!Array.isArray(events)) return fail("events must be an array");
  if (events.length > MAX_EVENTS) return fail("too many events");

  const down = new Uint8Array(KEY_COUNT);
  let lastTick = 0;
  let perTick = 0;
  const out: InputEvent[] = [];
  for (let i = 0; i < events.length; i++) {
    const e: unknown = events[i];
    if (!Array.isArray(e) || e.length !== 3) return fail(`event ${i}: must be [tick, key, down]`);
    const [tick, key, isDown] = e as unknown[];
    if (!Number.isInteger(tick) || (tick as number) < 0 || (tick as number) >= RUN_TICKS) {
      return fail(`event ${i}: tick out of range`);
    }
    if (!Number.isInteger(key) || (key as number) < 0 || (key as number) >= KEY_COUNT) {
      return fail(`event ${i}: unknown key`);
    }
    if (isDown !== 0 && isDown !== 1) return fail(`event ${i}: down must be 0 or 1`);
    const t = tick as number;
    const k = key as Key;
    if (t < lastTick) return fail(`event ${i}: ticks must not decrease`);
    perTick = t === lastTick ? perTick + 1 : 1;
    if (perTick > MAX_EVENTS_PER_TICK) return fail(`event ${i}: too many events in one tick`);
    if (down[k] === isDown) return fail(`event ${i}: key state did not change`);
    down[k] = isDown;
    lastTick = t;
    out.push([t, k, isDown]);
  }
  return { ok: true, value: { v: TETRIS_LOG_VERSION, ruleset: TETRIS_RULESET_ID, events: out } };
}

/** Runs a validated log to completion. Rejects logs with events after the run ended. */
export function replayTetris(seed: SeedHex, log: TetrisRunLog): Validation<TetrisRunResult> {
  const game = new TetrisGame(parseSeedHex(seed));
  const events = log.events;
  let i = 0;
  const batch: InputEvent[] = [];
  while (!game.over) {
    batch.length = 0;
    while (i < events.length && events[i]![0] === game.tick) batch.push(events[i++]!);
    game.step(batch);
  }
  if (i < events.length) return fail("events after the run ended");
  return {
    ok: true,
    value: {
      score: game.score,
      lines: game.lines,
      level: game.level,
      pieces: game.piecesPlaced,
      ticks: game.tick,
      endReason: game.over,
      hash: game.hash(),
    },
  };
}

export interface TetrisClaim {
  readonly score: number;
  readonly hash: string;
}

/**
 * Server-side verification: re-simulates the run from
 * the trusted seed and accepts only if both the score and final state hash match.
 */
export function verifyTetrisRun(seed: SeedHex, rawLog: unknown, claim: TetrisClaim): Validation<TetrisRunResult> {
  const parsed = validateTetrisLog(rawLog);
  if (!parsed.ok) return parsed;
  const replay = replayTetris(seed, parsed.value);
  if (!replay.ok) return replay;
  if (replay.value.score !== claim.score) return fail("score mismatch");
  if (replay.value.hash !== claim.hash) return fail("state hash mismatch");
  return replay;
}

/** Client-side helper that records canonical key transitions against the engine tick. */
export class TetrisInputRecorder {
  private readonly down = new Uint8Array(KEY_COUNT);
  private readonly events: InputEvent[] = [];
  private pending: [Key, 0 | 1][] = [];

  /** Queues a transition for the next simulated tick. Duplicate transitions are ignored. */
  set(key: Key, isDown: boolean): void {
    const d = isDown ? 1 : 0;
    if (this.down[key] === d) return;
    if (this.pending.length >= MAX_EVENTS_PER_TICK || this.events.length + this.pending.length >= MAX_EVENTS) return;
    this.down[key] = d;
    this.pending.push([key, d]);
  }

  releaseAll(): void {
    for (let k = 0; k < KEY_COUNT; k++) if (this.down[k]) this.set(k as Key, false);
  }

  /** Returns and commits the queued transitions, stamped with the tick about to be simulated. */
  take(tick: number): readonly InputEvent[] {
    if (this.pending.length === 0) return [];
    const batch = this.pending.map(([key, d]): InputEvent => [tick, key, d]);
    this.pending = [];
    this.events.push(...batch);
    return batch;
  }

  toLog(): TetrisRunLog {
    return { v: TETRIS_LOG_VERSION, ruleset: TETRIS_RULESET_ID, events: this.events.slice() };
  }
}
