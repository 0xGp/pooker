import { Sfc32 } from "../prng";
import { parseSeedHex, seedFromLabel, type SeedHex } from "../seed";
import { KEY_COUNT, TetrisGame, type Key } from "../tetris/game";
import { TetrisInputRecorder, type TetrisRunLog } from "../tetris/replay";

/**
 * Plays a full run with pseudo-random key toggles driven by its own PRNG.
 * Not a good player; it exists to produce long, valid, reproducible logs that
 * exercise every key for determinism and tamper tests.
 */
export function generateScriptedTetrisLog(seed: SeedHex, script: string, actionPercent = 12): TetrisRunLog {
  const game = new TetrisGame(parseSeedHex(seed));
  const rng = Sfc32.fromSeed(parseSeedHex(seedFromLabel(script)));
  const recorder = new TetrisInputRecorder();
  const held = new Uint8Array(KEY_COUNT);
  while (!game.over) {
    if (rng.nextInt(100) < actionPercent) {
      const key = rng.nextInt(KEY_COUNT) as Key;
      held[key] = held[key] ? 0 : 1;
      recorder.set(key, held[key] === 1);
    }
    game.step(recorder.take(game.tick));
  }
  return recorder.toLog();
}
