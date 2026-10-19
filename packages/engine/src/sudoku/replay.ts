import { parseSeedHex, type SeedHex } from "../seed";
import { SudokuGame, type EndReason, type Placement } from "./game";
import { MAX_TICKS, SUDOKU_RULESET_ID } from "./rules";

export const SUDOKU_LOG_VERSION = 1;
export const MAX_EVENTS = 2000;
export const MAX_EVENTS_PER_TICK = 8;

export interface SudokuRunLog {
  readonly v: typeof SUDOKU_LOG_VERSION;
  readonly ruleset: typeof SUDOKU_RULESET_ID;
  readonly events: readonly Placement[];
}

export interface SudokuRunResult {
  readonly score: number;
  readonly mistakes: number;
  readonly ticks: number;
  readonly clues: number;
  readonly solved: boolean;
  readonly endReason: EndReason | null;
  readonly hash: string;
}

export type Validation<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

export function validateSudokuLog(raw: unknown): Validation<SudokuRunLog> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("log must be an object");
  const obj = raw as Record<string, unknown>;
  if (obj.v !== SUDOKU_LOG_VERSION) return fail("unsupported log version");
  if (obj.ruleset !== SUDOKU_RULESET_ID) return fail("unsupported ruleset");
  const events = obj.events;
  if (!Array.isArray(events)) return fail("events must be an array");
  if (events.length > MAX_EVENTS) return fail("too many events");

  let lastTick = 0;
  let perTick = 0;
  const out: Placement[] = [];
  for (let i = 0; i < events.length; i++) {
    const e: unknown = events[i];
    if (!Array.isArray(e) || e.length !== 3) return fail(`event ${i}: must be [tick, cell, digit]`);
    const [tick, cell, digit] = e as unknown[];
    if (!Number.isInteger(tick) || (tick as number) < 0 || (tick as number) >= MAX_TICKS) return fail(`event ${i}: tick out of range`);
    if (!Number.isInteger(cell) || (cell as number) < 0 || (cell as number) > 80) return fail(`event ${i}: cell out of range`);
    if (!Number.isInteger(digit) || (digit as number) < 0 || (digit as number) > 9) return fail(`event ${i}: digit out of range`);
    const t = tick as number;
    if (t < lastTick) return fail(`event ${i}: ticks must not decrease`);
    perTick = t === lastTick ? perTick + 1 : 1;
    if (perTick > MAX_EVENTS_PER_TICK) return fail(`event ${i}: too many events in one tick`);
    lastTick = t;
    out.push([t, cell as number, digit as number]);
  }
  return { ok: true, value: { v: SUDOKU_LOG_VERSION, ruleset: SUDOKU_RULESET_ID, events: out } };
}

export function replaySudoku(seed: SeedHex, log: SudokuRunLog): Validation<SudokuRunResult> {
  const game = new SudokuGame(parseSeedHex(seed));
  const events = log.events;
  for (let i = 0; i < events.length; i++) {
    const [tick, cell, digit] = events[i]!;
    if (game.over) return fail("events after the run ended");
    while (game.tick < tick) {
      game.advance();
      if (game.over) return fail("events after the run ended");
    }
    try {
      game.place(cell, digit);
    } catch {
      return fail(`event ${i}: illegal placement`);
    }
  }
  if (!game.over) {
    while (!game.over) game.advance();
  }
  return {
    ok: true,
    value: {
      score: game.score,
      mistakes: game.mistakes,
      ticks: game.tick,
      clues: game.clues,
      solved: game.solved,
      endReason: game.over,
      hash: game.hash(),
    },
  };
}

export interface SudokuClaim {
  readonly score: number;
  readonly hash: string;
}

export function verifySudokuRun(seed: SeedHex, rawLog: unknown, claim: SudokuClaim): Validation<SudokuRunResult> {
  const parsed = validateSudokuLog(rawLog);
  if (!parsed.ok) return parsed;
  const replay = replaySudoku(seed, parsed.value);
  if (!replay.ok) return replay;
  if (!replay.value.solved) return fail("puzzle was not solved");
  if (replay.value.score !== claim.score) return fail("score mismatch");
  if (replay.value.hash !== claim.hash) return fail("state hash mismatch");
  return replay;
}
