import { Sfc32 } from "../prng";
import { parseSeedHex, seedFromLabel, type SeedHex } from "../seed";
import { replayTetris, type TetrisRunLog } from "../tetris/replay";
import { generatePlannerTetrisLog } from "./planner-bot";
import { generateScriptedTetrisLog } from "./scripted-player";

export type VectorPlayer = "random" | "planner";

export interface VectorSpec {
  readonly seed: SeedHex;
  readonly player: VectorPlayer;
  readonly script: string;
  /** Only used by the random player. */
  readonly actionPercent: number;
}

export interface VectorResult {
  readonly prngFirst8: readonly number[];
  readonly score: number;
  readonly lines: number;
  readonly pieces: number;
  readonly ticks: number;
  readonly endReason: string;
  readonly hash: string;
  readonly eventCount: number;
}

export const VECTOR_SPECS: readonly VectorSpec[] = [
  { seed: "0".repeat(64), player: "random", script: "zero", actionPercent: 12 },
  { seed: "f".repeat(64), player: "random", script: "ones", actionPercent: 60 },
  { seed: seedFromLabel("vector:1"), player: "random", script: "calm", actionPercent: 4 },
  { seed: "0".repeat(64), player: "planner", script: "planner-zero", actionPercent: 0 },
  { seed: seedFromLabel("vector:2"), player: "planner", script: "planner-a", actionPercent: 0 },
  { seed: seedFromLabel("vector:3"), player: "planner", script: "planner-b", actionPercent: 0 },
  { seed: seedFromLabel("vector:4"), player: "planner", script: "planner-c", actionPercent: 0 },
  { seed: seedFromLabel("daily:2026-10-18"), player: "planner", script: "planner-daily", actionPercent: 0 },
];

export function generateVectorLog(spec: VectorSpec): TetrisRunLog {
  switch (spec.player) {
    case "random":
      return generateScriptedTetrisLog(spec.seed, spec.script, spec.actionPercent);
    case "planner":
      return generatePlannerTetrisLog(spec.seed, spec.script);
    default: {
      const exhaustive: never = spec.player;
      throw new Error(`unknown player ${String(exhaustive)}`);
    }
  }
}

/** Computes the result for one vector. Identical in every JS runtime, which is what the tests assert. */
export function computeVector(spec: VectorSpec): VectorResult {
  const rng = Sfc32.fromSeed(parseSeedHex(spec.seed));
  const prngFirst8 = Array.from({ length: 8 }, () => rng.nextU32());
  const log = generateVectorLog(spec);
  const replay = replayTetris(spec.seed, log);
  if (!replay.ok) throw new Error(`vector replay failed: ${replay.reason}`);
  const r = replay.value;
  return {
    prngFirst8,
    score: r.score,
    lines: r.lines,
    pieces: r.pieces,
    ticks: r.ticks,
    endReason: r.endReason,
    hash: r.hash,
    eventCount: log.events.length,
  };
}
