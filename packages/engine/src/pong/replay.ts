import { parseSeedHex, type SeedHex } from "../seed";
import { KEY_COUNT, PongGame, type EndReason, type InputEvent, type Key } from "./game";
import { PADDLE_RULESET_ID, RUN_TICKS } from "./rules";

export const PADDLE_LOG_VERSION = 1;
export const MAX_EVENTS = 4000;
export const MAX_EVENTS_PER_TICK = KEY_COUNT * 2;

export interface PaddleRunLog {
  readonly v: typeof PADDLE_LOG_VERSION;
  readonly ruleset: typeof PADDLE_RULESET_ID;
  readonly events: readonly InputEvent[];
}

export interface PaddleRunResult {
  readonly score: number;
  readonly cpuPoints: number;
  readonly longestRally: number;
  readonly ticks: number;
  readonly endReason: EndReason;
  readonly hash: string;
}

export type Validation<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

export function validatePaddleLog(raw: unknown): Validation<PaddleRunLog> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("log must be an object");
  const obj = raw as Record<string, unknown>;
  if (obj.v !== PADDLE_LOG_VERSION) return fail("unsupported log version");
  if (obj.ruleset !== PADDLE_RULESET_ID) return fail("unsupported ruleset");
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
    if (!Number.isInteger(tick) || (tick as number) < 0 || (tick as number) >= RUN_TICKS) return fail(`event ${i}: tick out of range`);
    if (!Number.isInteger(key) || (key as number) < 0 || (key as number) >= KEY_COUNT) return fail(`event ${i}: unknown key`);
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
  return { ok: true, value: { v: PADDLE_LOG_VERSION, ruleset: PADDLE_RULESET_ID, events: out } };
}

export function replayPaddle(seed: SeedHex, log: PaddleRunLog): Validation<PaddleRunResult> {
  const game = new PongGame(parseSeedHex(seed));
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
      score: game.playerPoints,
      cpuPoints: game.cpuPoints,
      longestRally: game.longestRally,
      ticks: game.tick,
      endReason: game.over ?? "time",
      hash: game.hash(),
    },
  };
}

export interface PaddleClaim {
  readonly score: number;
  readonly hash: string;
}

export function verifyPaddleRun(seed: SeedHex, rawLog: unknown, claim: PaddleClaim): Validation<PaddleRunResult> {
  const parsed = validatePaddleLog(rawLog);
  if (!parsed.ok) return parsed;
  const replay = replayPaddle(seed, parsed.value);
  if (!replay.ok) return replay;
  if (replay.value.score !== claim.score) return fail("score mismatch");
  if (replay.value.hash !== claim.hash) return fail("state hash mismatch");
  return replay;
}

export class PaddleInputRecorder {
  private readonly down = new Uint8Array(KEY_COUNT);
  private readonly events: InputEvent[] = [];
  private pending: [Key, 0 | 1][] = [];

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

  take(tick: number): readonly InputEvent[] {
    if (this.pending.length === 0) return [];
    const batch = this.pending.map(([key, d]): InputEvent => [tick, key, d]);
    this.pending = [];
    this.events.push(...batch);
    return batch;
  }

  toLog(): PaddleRunLog {
    return { v: PADDLE_LOG_VERSION, ruleset: PADDLE_RULESET_ID, events: this.events.slice() };
  }
}
