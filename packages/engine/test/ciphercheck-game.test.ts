import { describe, expect, it } from "vitest";
import { CiphercheckMatch, countSide, fogView, isCpu, isPlayer, legalMoves } from "../src/ciphercheck";

describe("ciphercheck", () => {
  it("sets up 12 pieces per side", () => {
    const m = CiphercheckMatch.start();
    expect(countSide(m.state.cells, "player")).toBe(12);
    expect(countSide(m.state.cells, "cpu")).toBe(12);
    expect(m.movesForPlayer().length).toBeGreaterThan(0);
  });

  it("hides distant enemy pieces in fog", () => {
    const m = CiphercheckMatch.start();
    const view = fogView(m.state.cells);
    let hidden = 0;
    let visibleEnemy = 0;
    for (let i = 0; i < view.length; i++) {
      if (isCpu(m.state.cells[i]! as 3 | 4) && view[i] === 0) hidden++;
      if (isCpu(view[i]! as 3 | 4)) visibleEnemy++;
    }
    expect(hidden).toBeGreaterThan(0);
    // Opening: front ranks may be adjacent across the gap? rows 2 and 5 are not adjacent.
    expect(visibleEnemy).toBe(0);
  });

  it("plays a quiet move then CPU replies", () => {
    const m = CiphercheckMatch.start();
    const move = m.movesForPlayer().find((x) => x.capture === null);
    expect(move).toBeTruthy();
    m.apply(move!, "player");
    expect(m.state.turn).toBe("cpu");
    m.cpuMove();
    expect(m.state.turn).toBe("player");
    expect(m.state.winner).toBeNull();
  });

  it("lists only player-side moves", () => {
    const m = CiphercheckMatch.start();
    for (const mv of legalMoves(m.state.cells, "player")) {
      expect(isPlayer(m.state.cells[mv.from]! as 1 | 2)).toBe(true);
    }
  });
});
