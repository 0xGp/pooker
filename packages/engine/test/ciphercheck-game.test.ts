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

  it("lets a flying king slide any distance on diagonals", () => {
    const cells = new Uint8Array(64);
    // Player king on dark square near center; clear path down-right and up-left
    cells[idx(4, 3)] = 2;
    const moves = legalMoves(cells, "player");
    const tos = new Set(moves.map((m) => m.to));
    expect(tos.has(idx(3, 2))).toBe(true);
    expect(tos.has(idx(2, 1))).toBe(true);
    expect(tos.has(idx(1, 0))).toBe(true);
    expect(tos.has(idx(5, 4))).toBe(true);
    expect(tos.has(idx(6, 5))).toBe(true);
    expect(tos.has(idx(7, 6))).toBe(true);
    expect(moves.every((m) => m.capture === null)).toBe(true);
  });

  it("Peeks the opponent last-move trail with yellow cells", () => {
    const m = CiphercheckMatch.start();
    const move = m.movesForPlayer().find((x) => x.capture === null)!;
    m.apply(move, "player");
    m.cpuMove();
    const trail = m.state.lastMove.cpu;
    expect(trail).toBeTruthy();
    const { cells, cost } = m.castGlimpse("player");
    expect(cost).toBe(25);
    expect(cells).toContain(trail!.from);
    expect(cells).toContain(trail!.to);
    expect(m.state.peekCells.player).toEqual(cells);
    const view = m.visibleFor("player");
    // Landing cell should be visible under Peek if an enemy sits there
    if (isCpu(m.state.cells[trail!.to]! as 3 | 4)) {
      expect(view[trail!.to]).toBe(m.state.cells[trail!.to]);
    }
  });

  it("lets a flying king capture from distance and land beyond", () => {
    const cells = new Uint8Array(64);
    cells[idx(7, 0)] = 2; // player king
    cells[idx(4, 3)] = 3; // cpu man on same diagonal
    const moves = legalMoves(cells, "player").filter((m) => m.capture !== null);
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every((m) => m.capture === idx(4, 3))).toBe(true);
    expect(moves.some((m) => m.to === idx(3, 4))).toBe(true);
    expect(moves.some((m) => m.to === idx(2, 5))).toBe(true);
    expect(moves.some((m) => m.to === idx(0, 7))).toBe(true);
  });
});

function idx(row: number, col: number): number {
  return row * 8 + col;
}
