import { describe, expect, it } from "vitest";
import { parseSeedHex, seedFromLabel, sudoku } from "../src/index";

function solveLog(game: sudoku.SudokuGame): sudoku.Placement[] {
  const events: sudoku.Placement[] = [];
  let tick = 0;
  for (let cell = 0; cell < 81; cell++) {
    if (game.givens[cell] !== 0) continue;
    events.push([tick, cell, game.solution[cell]!]);
    tick += 30;
  }
  return events;
}

describe("sudoku", () => {
  it("deals the same unique puzzle from a seed", () => {
    const seed = parseSeedHex(seedFromLabel("sudoku:daily"));
    const a = sudoku.generatePuzzle(seed);
    const b = sudoku.generatePuzzle(seed);
    expect(a.clues).toBe(b.clues);
    expect(Array.from(a.givens)).toEqual(Array.from(b.givens));
    expect(a.clues).toBeGreaterThanOrEqual(sudoku.CLUE_MIN);
    expect(a.clues).toBeLessThanOrEqual(sudoku.CLUE_MAX);
    expect(sudoku.countSolutions(a.givens, 2)).toBe(1);
    for (let i = 0; i < 81; i++) if (a.givens[i] !== 0) expect(a.givens[i]).toBe(a.solution[i]);
  });

  it("keeps several seeds inside the clue band", () => {
    for (const name of ["s1", "s2", "s3", "s4"]) {
      const puzzle = sudoku.generatePuzzle(parseSeedHex(seedFromLabel(name)));
      expect(puzzle.clues).toBeGreaterThanOrEqual(sudoku.CLUE_MIN);
      expect(puzzle.clues).toBeLessThanOrEqual(sudoku.CLUE_MAX);
    }
  });

  it("scores a clean solve above a solve with a mistake", () => {
    const seed = seedFromLabel("sudoku:score");
    const clean = new sudoku.SudokuGame(parseSeedHex(seed));
    const events = solveLog(clean);
    const good = sudoku.verifySudokuRun(seed, { v: 1, ruleset: "sudoku-v1", events }, { score: 0, hash: "00000000" });
    expect(good.ok).toBe(false);

    const played = new sudoku.SudokuGame(parseSeedHex(seed));
    for (const [tick, cell, digit] of events) {
      while (played.tick < tick) played.advance();
      played.place(cell, digit);
    }
    const verdict = sudoku.verifySudokuRun(seed, { v: 1, ruleset: "sudoku-v1", events }, { score: played.score, hash: played.hash() });
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.value.solved).toBe(true);
    expect(verdict.value.mistakes).toBe(0);

    const sloppy = events.map((event, index) => (index === 0 ? [event[0], event[1], event[2] === 1 ? 2 : 1] : event)) as sudoku.Placement[];
    sloppy.splice(1, 0, [events[0]![0], events[0]![1], events[0]![2]]);
    const punished = new sudoku.SudokuGame(parseSeedHex(seed));
    for (const [tick, cell, digit] of sloppy) {
      while (punished.tick < tick) punished.advance();
      punished.place(cell, digit);
    }
    expect(punished.mistakes).toBe(1);
    expect(punished.score).toBeLessThan(played.score);
  });
});
