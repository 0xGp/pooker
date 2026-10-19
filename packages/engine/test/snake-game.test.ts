import { describe, expect, it } from "vitest";
import { parseSeedHex, seedFromLabel, snake } from "../src/index";
import { COLS, ROWS } from "../src/snake/rules";

type Game = snake.SnakeGame;

function newGame(label: string): Game {
  return new snake.SnakeGame(parseSeedHex(seedFromLabel(label)));
}

/** Shortest signed step from a to b on a ring of size n. */
function wrapDelta(a: number, b: number, n: number): number {
  let d = (b - a + n) % n;
  if (d > n / 2) d -= n;
  return d;
}

/** Heads for the apple and avoids stepping straight into its own body. */
function chase(game: Game): snake.Dir {
  const head = game.body()[0]!;
  const occupied = new Set(game.body());
  const dx = wrapDelta(head % COLS, game.apple % COLS, COLS);
  const dy = wrapDelta((head / COLS) | 0, (game.apple / COLS) | 0, ROWS);
  const wanted: snake.Dir[] = [];
  if (dx > 0) wanted.push(snake.Dir.Right);
  if (dx < 0) wanted.push(snake.Dir.Left);
  if (dy > 0) wanted.push(snake.Dir.Down);
  if (dy < 0) wanted.push(snake.Dir.Up);
  wanted.push(snake.Dir.Up, snake.Dir.Right, snake.Dir.Down, snake.Dir.Left);
  for (const d of wanted) {
    if ((d + 2) % 4 === game.dir) continue;
    const col = (head % COLS + [0, 1, 0, -1][d]! + COLS) % COLS;
    const row = (((head / COLS) | 0) + [-1, 0, 1, 0][d]! + ROWS) % ROWS;
    if (!occupied.has(row * COLS + col)) return d;
  }
  return game.dir;
}

/** Plays with the chase bot until `done` says stop or the run ends. Returns the recorder. */
function playChasing(game: Game, done: (g: Game) => boolean): snake.SnakeInputRecorder {
  const recorder = new snake.SnakeInputRecorder();
  let last: snake.Dir | null = null;
  while (!game.over && !done(game)) {
    const d = chase(game);
    if (d !== last && d !== game.dir) {
      recorder.press(d);
      last = d;
    } else if (d === game.dir) {
      last = null;
    }
    game.step(recorder.take(game.tick));
  }
  return recorder;
}

/** Steps until the head moves once. */
function stepOneMove(game: Game, recorder: snake.SnakeInputRecorder): void {
  const head = game.body()[0];
  while (!game.over && game.body()[0] === head) game.step(recorder.take(game.tick));
}

describe("snake", () => {
  it("wraps around the edges and lasts the full run with no input", () => {
    const game = newGame("snake:idle");
    while (!game.over) game.step([]);
    expect(game.over).toBe("time");
    expect(game.tick).toBe(snake.MAX_TICKS);
  });

  it("grows by one cell and scores for every apple", () => {
    const game = newGame("snake:grow");
    playChasing(game, (g) => g.apples >= 8);
    expect(game.apples).toBe(8);
    expect(game.length).toBe(snake.START_LENGTH + 8);
    // Five apples at level 1, three at level 2.
    expect(game.score).toBe(5 * 10 + 3 * 20);
    expect(game.level).toBe(2);
  });

  it("never places an apple on the snake", () => {
    const game = newGame("snake:apple");
    const recorder = new snake.SnakeInputRecorder();
    let last: snake.Dir | null = null;
    while (!game.over && game.apples < 30) {
      expect(game.body()).not.toContain(game.apple);
      const d = chase(game);
      if (d !== last && d !== game.dir) {
        recorder.press(d);
        last = d;
      }
      game.step(recorder.take(game.tick));
    }
    expect(game.apples).toBeGreaterThan(10);
  });

  it("ends the run when the snake runs into itself", () => {
    const game = newGame("snake:crash");
    const recorder = playChasing(game, (g) => g.length >= 6);
    expect(game.over).toBeNull();
    // Three right turns in a row close a loop onto the body.
    for (let i = 1; i <= 3 && !game.over; i++) {
      recorder.press(((game.dir + 1) % 4) as snake.Dir);
      stepOneMove(game, recorder);
    }
    expect(game.over).toBe("crash");
    const score = game.score;
    expect(() => game.step([])).toThrow();
    expect(game.score).toBe(score);
  });

  it("ignores a turn straight back into the neck", () => {
    const game = newGame("snake:reverse");
    const recorder = new snake.SnakeInputRecorder();
    expect(game.dir).toBe(snake.Dir.Right);
    recorder.press(snake.Dir.Left);
    stepOneMove(game, recorder);
    stepOneMove(game, recorder);
    expect(game.dir).toBe(snake.Dir.Right);
    expect(game.over).toBeNull();
  });

  it("replays a played run to the same score and state", () => {
    const seed = seedFromLabel("snake:replay");
    const game = new snake.SnakeGame(parseSeedHex(seed));
    const recorder = playChasing(game, () => false);
    const verdict = snake.verifySnakeRun(seed, recorder.toLog(), { score: game.score, hash: game.hash() });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.value.length).toBe(game.length);
      expect(verdict.value.ticks).toBe(game.tick);
    }
  });

  it("rejects a forged score and a malformed log", () => {
    const seed = seedFromLabel("snake:forge");
    const game = new snake.SnakeGame(parseSeedHex(seed));
    while (!game.over) game.step([]);
    const log = { v: 1, ruleset: snake.SNAKE_RULESET_ID, events: [] };
    expect(snake.verifySnakeRun(seed, log, { score: game.score + 10, hash: game.hash() }).ok).toBe(false);
    expect(snake.verifySnakeRun(seed, { ...log, events: [[5, 9]] }, { score: game.score, hash: game.hash() }).ok).toBe(false);
    expect(snake.verifySnakeRun(seed, { ...log, events: [[9, 1], [3, 1]] }, { score: game.score, hash: game.hash() }).ok).toBe(false);
  });
});
