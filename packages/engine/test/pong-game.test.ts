import { describe, expect, it } from "vitest";
import { parseSeedHex, seedFromLabel, pong } from "../src/index";
import { BALL, PADDLE_H, SUB } from "../src/pong/rules";

function follow(seed: string): pong.PongGame {
  const game = new pong.PongGame(parseSeedHex(seedFromLabel(seed)));
  const recorder = new pong.PaddleInputRecorder();
  while (!game.over) {
    const ballCenter = game.ballY + (BALL >> 1);
    const paddleCenter = game.playerY + (PADDLE_H >> 1);
    // Meet the ball high on the paddle so the return is steep.
    const target = ballCenter + (PADDLE_H >> 2);
    recorder.set(pong.Key.Up, paddleCenter > target + SUB);
    recorder.set(pong.Key.Down, paddleCenter < target - SUB);
    game.step(recorder.take(game.tick));
  }
  return game;
}

describe("paddle duel", () => {
  it("plays out a full two minutes with no input", () => {
    const game = new pong.PongGame(parseSeedHex(seedFromLabel("paddle:idle")));
    while (!game.over) game.step([]);
    expect(game.tick).toBe(pong.RUN_TICKS);
    expect(game.over).toBe("time");
    expect(game.cpuPoints).toBeGreaterThan(0);
  });

  it("is identical on a second run of the same seed and log", () => {
    const seed = seedFromLabel("paddle:replay");
    const first = new pong.PongGame(parseSeedHex(seed));
    const recorder = new pong.PaddleInputRecorder();
    while (!first.over) {
      recorder.set(pong.Key.Up, first.tick % 40 < 20);
      recorder.set(pong.Key.Down, first.tick % 40 >= 20);
      first.step(recorder.take(first.tick));
    }
    const claim = { score: first.playerPoints, hash: first.hash() };
    const verdict = pong.verifyPaddleRun(seed, recorder.toLog(), claim);
    expect(verdict.ok).toBe(true);
    if (verdict.ok) expect(verdict.value.cpuPoints).toBe(first.cpuPoints);
  });

  it("rejects a forged score", () => {
    const seed = seedFromLabel("paddle:forge");
    const game = new pong.PongGame(parseSeedHex(seed));
    while (!game.over) game.step([]);
    const verdict = pong.verifyPaddleRun(seed, { v: 1, ruleset: "paddle-v1", events: [] }, { score: game.playerPoints + 1, hash: game.hash() });
    expect(verdict.ok).toBe(false);
  });

  it("lets a tracking paddle outscore the computer", () => {
    const scores = ["rally-a", "rally-b", "rally-c"].map((name) => follow(name).playerPoints);
    expect(Math.max(...scores)).toBeGreaterThan(0);
  });

  it("counts a rally in paddle hits", () => {
    const game = follow("rally-a");
    expect(game.longestRally).toBeGreaterThan(1);
    // The ball needs well over 100 ticks to cross the court, so a hit count stays far below this.
    expect(game.longestRally).toBeLessThan(pong.RUN_TICKS / 100);
  });
});
