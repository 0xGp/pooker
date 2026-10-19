import { parseSeedHex, type SeedHex } from "../seed";
import { DIR_COUNT, SnakeGame, type Dir, type EndReason, type InputEvent } from "./game";
import { MAX_TICKS, SNAKE_RULESET_ID } from "./rules";

export const SNAKE_LOG_VERSION = 1;
export const MAX_EVENTS = 6000;
export const MAX_EVENTS_PER_TICK = DIR_COUNT;

export interface SnakeRunLog {
  readonly v: typeof SNAKE_LOG_VERSION;
  readonly ruleset: typeof SNAKE_RULESET_ID;
  readonly events: readonly InputEvent[];
}

export interface SnakeRunResult {
  readonly score: number;
  readonly length: number;
  readonly apples: number;
  readonly ticks: number;
  readonly endReason: EndReason;
  readonly hash: string;
}

export type Validation<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

export function validateSnakeLog(raw: unknown): Validation<SnakeRunLog> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("log must be an object");
  const obj = raw as Record<string, unknown>;
  if (obj.v !== SNAKE_LOG_VERSION) return fail("unsupported log version");
  if (obj.ruleset !== SNAKE_RULESET_ID) return fail("unsupported ruleset");
  const events = obj.events;
  if (!Array.isArray(events)) return fail("events must be an array");
  if (events.length > MAX_EVENTS) return fail("too many events");

  let lastTick = 0;
  let perTick = 0;
  const out: InputEvent[] = [];
  for (let i = 0; i < events.length; i++) {
    const e: unknown = events[i];
    if (!Array.isArray(e) || e.length !== 2) return fail(`event ${i}: must be [tick, dir]`);
    const [tick, dir] = e as unknown[];
    if (!Number.isInteger(tick) || (tick as number) < 0 || (tick as number) >= MAX_TICKS) return fail(`event ${i}: tick out of range`);
    if (!Number.isInteger(dir) || (dir as number) < 0 || (dir as number) >= DIR_COUNT) return fail(`event ${i}: unknown direction`);
    const t = tick as number;
    if (t < lastTick) return fail(`event ${i}: ticks must not decrease`);
    perTick = t === lastTick ? perTick + 1 : 1;
    if (perTick > MAX_EVENTS_PER_TICK) return fail(`event ${i}: too many events in one tick`);
    lastTick = t;
    out.push([t, dir as Dir]);
  }
  return { ok: true, value: { v: SNAKE_LOG_VERSION, ruleset: SNAKE_RULESET_ID, events: out } };
}

export function replaySnake(seed: SeedHex, log: SnakeRunLog): Validation<SnakeRunResult> {
  const game = new SnakeGame(parseSeedHex(seed));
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
      length: game.length,
      apples: game.apples,
      ticks: game.tick,
      endReason: game.over ?? "time",
      hash: game.hash(),
    },
  };
}

export interface SnakeClaim {
  readonly score: number;
  readonly hash: string;
}

export function verifySnakeRun(seed: SeedHex, rawLog: unknown, claim: SnakeClaim): Validation<SnakeRunResult> {
  const parsed = validateSnakeLog(rawLog);
  if (!parsed.ok) return parsed;
  const replay = replaySnake(seed, parsed.value);
  if (!replay.ok) return replay;
  if (replay.value.score !== claim.score) return fail("score mismatch");
  if (replay.value.hash !== claim.hash) return fail("state hash mismatch");
  return replay;
}

/** Collects direction presses and stamps them with the tick they apply to. */
export class SnakeInputRecorder {
  private readonly events: InputEvent[] = [];
  private pending: Dir[] = [];

  press(dir: Dir): void {
    if (this.pending.length >= MAX_EVENTS_PER_TICK || this.events.length + this.pending.length >= MAX_EVENTS) return;
    this.pending.push(dir);
  }

  take(tick: number): readonly InputEvent[] {
    if (this.pending.length === 0) return [];
    const batch = this.pending.map((dir): InputEvent => [tick, dir]);
    this.pending = [];
    this.events.push(...batch);
    return batch;
  }

  toLog(): SnakeRunLog {
    return { v: SNAKE_LOG_VERSION, ruleset: SNAKE_RULESET_ID, events: this.events.slice() };
  }
}
