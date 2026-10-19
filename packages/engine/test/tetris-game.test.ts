import { describe, expect, it } from "vitest";
import { parseSeedHex, seedFromLabel, tetris } from "../src/index";
import { generatePlannerTetrisLog, generateScriptedTetrisLog } from "../src/testing/index";

const { TetrisGame, Key, Piece, pieceCells, BOARD_WIDTH, BOARD_HEIGHT, RUN_TICKS, DAS_TICKS, ARR_TICKS } = tetris;
type Game = InstanceType<typeof TetrisGame>;
type InputEvent = tetris.InputEvent;
type KeyT = tetris.Key;

function gameStartingWith(piece: tetris.Piece): Game {
  for (let i = 0; i < 1000; i++) {
    const game = new TetrisGame(parseSeedHex(seedFromLabel(`start:${i}`)));
    if (game.active.type === piece) return game;
  }
  throw new Error("no seed found");
}

function press(game: Game, key: KeyT): void {
  game.step([[game.tick, key, 1]]);
  if (!game.over) game.step([[game.tick, key, 0]]);
}

function stepIdle(game: Game, ticks: number): void {
  for (let i = 0; i < ticks && !game.over; i++) game.step([]);
}

function assertActiveValid(game: Game): void {
  const p = game.active;
  const cells = pieceCells(p.type, p.rotation);
  for (let i = 0; i < cells.length; i += 2) {
    const x = p.x + cells[i]!;
    const y = p.y + cells[i + 1]!;
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThan(BOARD_WIDTH);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThan(BOARD_HEIGHT);
    expect(game.board[y * BOARD_WIDTH + x]).toBe(0);
  }
}

describe("TetrisGame timing", () => {
  it("ends with reason 'time' after exactly RUN_TICKS if the player survives", () => {
    const game = new TetrisGame(parseSeedHex(seedFromLabel("idle")));
    for (let i = 0; i < RUN_TICKS + 10 && !game.over; i++) {
      game.board.fill(0);
      game.step([]);
    }
    expect(game.over).toBe("time");
    expect(game.tick).toBe(RUN_TICKS);
    expect(() => game.step([])).toThrow();
  });

  it("tops out with block-out when hard dropping in place", () => {
    const game = new TetrisGame(parseSeedHex(seedFromLabel("stack")));
    for (let i = 0; i < 200 && !game.over; i++) press(game, Key.HardDrop);
    expect(game.over).toBe("block-out");
  });

  it("rejects events stamped with a different tick", () => {
    const game = new TetrisGame(parseSeedHex(seedFromLabel("tick")));
    expect(() => game.step([[5, Key.Left, 1]])).toThrow();
  });
});

describe("auto shift (DAS / ARR)", () => {
  it("moves once on press, then repeats DAS ticks later every ARR ticks", () => {
    const game = gameStartingWith(Piece.T);
    const x0 = game.active.x;
    const xs: number[] = [];
    game.step([[0, Key.Right, 1]]);
    xs.push(game.active.x);
    for (let t = 1; t <= DAS_TICKS + ARR_TICKS; t++) {
      game.step([]);
      xs.push(game.active.x);
    }
    expect(xs[0]).toBe(x0 + 1);
    expect(xs[DAS_TICKS - 1]).toBe(x0 + 1);
    expect(xs[DAS_TICKS]).toBe(x0 + 2);
    expect(xs[DAS_TICKS + 1]).toBe(x0 + 2);
    expect(xs[DAS_TICKS + ARR_TICKS]).toBe(x0 + 3);
  });

  it("stops at the wall", () => {
    const game = gameStartingWith(Piece.T);
    game.step([[0, Key.Left, 1]]);
    stepIdle(game, 40);
    expect(game.active.x).toBe(0);
  });
});

describe("hold", () => {
  it("can be used once per piece", () => {
    const game = gameStartingWith(Piece.T);
    const nextType = game.preview[0];
    press(game, Key.Hold);
    expect(game.held).toBe(Piece.T);
    expect(game.active.type).toBe(nextType);
    expect(game.canHold).toBe(false);
    press(game, Key.Hold);
    expect(game.held).toBe(Piece.T);
    expect(game.active.type).toBe(nextType);
  });

  it("is restored after the next lock", () => {
    const game = gameStartingWith(Piece.T);
    press(game, Key.Hold);
    press(game, Key.HardDrop);
    expect(game.canHold).toBe(true);
    press(game, Key.Hold);
    expect(game.active.type).toBe(Piece.T);
  });
});

describe("line clears", () => {
  it("scores a Tetris with an I piece into a 4-deep well", () => {
    const game = gameStartingWith(Piece.I);
    for (let y = BOARD_HEIGHT - 4; y < BOARD_HEIGHT; y++) {
      for (let x = 0; x < BOARD_WIDTH; x++) if (x !== 5) game.board[y * BOARD_WIDTH + x] = 8 - 1;
    }
    press(game, Key.RotateCw);
    expect(game.active.rotation).toBe(1);
    const dropRows = game.ghostY() - game.active.y;
    game.step([[game.tick, Key.HardDrop, 1]]);
    expect(game.lines).toBe(4);
    expect(game.score).toBe(800 + 2 * dropRows);
    expect(game.board.every((c) => c === 0)).toBe(true);
  });

  it("awards 1 point per soft-dropped row", () => {
    const game = gameStartingWith(Piece.O);
    const y0 = game.active.y;
    game.step([[0, Key.SoftDrop, 1]]);
    stepIdle(game, 9);
    const rows = game.active.y - y0;
    expect(rows).toBeGreaterThan(0);
    expect(game.score).toBe(rows);
  });
});

describe("invariants under long play", () => {
  const runs = [
    ...["a", "b", "c"].map((s) => ({ seed: seedFromLabel(`inv:${s}`), log: generatePlannerTetrisLog(seedFromLabel(`inv:${s}`), s) })),
    ...["d", "e"].map((s) => ({
      seed: seedFromLabel(`inv:${s}`),
      log: generateScriptedTetrisLog(seedFromLabel(`inv:${s}`), s, 40),
    })),
  ];

  for (const { seed, log } of runs) {
    it(`keeps the active piece valid and score monotonic (${seed.slice(0, 8)})`, () => {
      const game = new TetrisGame(parseSeedHex(seed));
      const events = log.events;
      let i = 0;
      let lastScore = 0;
      const batch: InputEvent[] = [];
      while (!game.over) {
        batch.length = 0;
        while (i < events.length && events[i]![0] === game.tick) batch.push(events[i++]!);
        game.step(batch);
        if (!game.over) assertActiveValid(game);
        expect(game.score).toBeGreaterThanOrEqual(lastScore);
        lastScore = game.score;
        for (const c of game.board) expect(c).toBeLessThanOrEqual(7);
      }
    });
  }
});
