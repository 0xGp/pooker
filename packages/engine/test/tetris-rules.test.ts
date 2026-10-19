import { describe, expect, it } from "vitest";
import { Sfc32, parseSeedHex, seedFromLabel, tetris } from "../src/index";

const { Piece, pieceCells, kickTests, SevenBag, lineClearAward, ALL_PIECES } = tetris;

function cellSet(cells: readonly number[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < cells.length; i += 2) out.push(`${cells[i]},${cells[i + 1]}`);
  return out.sort();
}

describe("pieces", () => {
  it("every piece has four cells in every rotation", () => {
    for (const p of ALL_PIECES) for (const r of [0, 1, 2, 3] as const) expect(pieceCells(p, r)).toHaveLength(8);
  });

  it("matches the SRS rotation states for I and T", () => {
    expect(cellSet(pieceCells(Piece.I, 1))).toEqual(cellSet([2, 0, 2, 1, 2, 2, 2, 3]));
    expect(cellSet(pieceCells(Piece.I, 2))).toEqual(cellSet([0, 2, 1, 2, 2, 2, 3, 2]));
    expect(cellSet(pieceCells(Piece.I, 3))).toEqual(cellSet([1, 0, 1, 1, 1, 2, 1, 3]));
    expect(cellSet(pieceCells(Piece.T, 1))).toEqual(cellSet([1, 0, 1, 1, 2, 1, 1, 2]));
    expect(cellSet(pieceCells(Piece.T, 2))).toEqual(cellSet([0, 1, 1, 1, 2, 1, 1, 2]));
    expect(cellSet(pieceCells(Piece.T, 3))).toEqual(cellSet([1, 0, 0, 1, 1, 1, 1, 2]));
  });

  it("O looks identical in every rotation", () => {
    const base = cellSet(pieceCells(Piece.O, 0));
    for (const r of [1, 2, 3] as const) expect(cellSet(pieceCells(Piece.O, r))).toEqual(base);
  });
});

describe("SRS kick tables (TetrisWiki, y up)", () => {
  it("JLSTZ 0->R and L->0 rows", () => {
    expect(kickTests(Piece.T, 0, true)).toEqual([0, 0, -1, 0, -1, 1, 0, -2, -1, -2]);
    expect(kickTests(Piece.J, 3, true)).toEqual([0, 0, -1, 0, -1, -1, 0, 2, -1, 2]);
  });

  it("I 0->R and 2->L rows", () => {
    expect(kickTests(Piece.I, 0, true)).toEqual([0, 0, -2, 0, 1, 0, -2, -1, 1, 2]);
    expect(kickTests(Piece.I, 2, false)).toEqual([0, 0, 1, 0, -2, 0, 1, -2, -2, 1]);
  });

  it("each rotation's kicks invert the reverse rotation's kicks", () => {
    for (const p of [Piece.T, Piece.I]) {
      for (const from of [0, 1, 2, 3] as const) {
        const to = ((from + 1) % 4) as 0 | 1 | 2 | 3;
        const cw = kickTests(p, from, true);
        const back = kickTests(p, to, false);
        expect(back.map((v) => -v + 0)).toEqual(cw.map((v) => v + 0));
      }
    }
  });

  it("O never kicks", () => {
    expect(kickTests(Piece.O, 0, true)).toEqual([0, 0]);
  });
});

describe("SevenBag", () => {
  it("deals every piece exactly once per bag of seven", () => {
    const bag = new SevenBag(Sfc32.fromSeed(parseSeedHex(seedFromLabel("bag"))), 5);
    for (let b = 0; b < 200; b++) {
      const dealt = Array.from({ length: 7 }, () => bag.next()).sort();
      expect(dealt).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
  });

  it("never has more than 12 pieces between two I pieces", () => {
    const bag = new SevenBag(Sfc32.fromSeed(parseSeedHex(seedFromLabel("drought"))), 5);
    let gap = 0;
    for (let i = 0; i < 20_000; i++) {
      if (bag.next() === Piece.I) gap = 0;
      else expect(++gap).toBeLessThanOrEqual(12);
    }
  });

  it("peek does not consume", () => {
    const bag = new SevenBag(Sfc32.fromSeed(parseSeedHex(seedFromLabel("peek"))), 5);
    const preview = bag.peek(5);
    expect(preview).toHaveLength(5);
    for (const p of preview) expect(bag.next()).toBe(p);
  });
});

describe("lineClearAward", () => {
  const fresh = { combo: -1, backToBack: false };

  it("uses the guideline table times level", () => {
    expect(lineClearAward(1, 1, fresh).points).toBe(100);
    expect(lineClearAward(2, 1, fresh).points).toBe(300);
    expect(lineClearAward(3, 1, fresh).points).toBe(500);
    expect(lineClearAward(4, 1, fresh).points).toBe(800);
    expect(lineClearAward(4, 3, fresh).points).toBe(2400);
  });

  it("applies back-to-back x1.5 only to consecutive Tetrises", () => {
    const first = lineClearAward(4, 1, fresh);
    expect(first.backToBack).toBe(true);
    const second = lineClearAward(4, 1, { combo: -1, backToBack: first.backToBack });
    expect(second.points).toBe(1200);
    const broken = lineClearAward(1, 1, { combo: -1, backToBack: true });
    expect(broken.backToBack).toBe(false);
  });

  it("a lock without a clear keeps back-to-back but ends the combo", () => {
    const none = lineClearAward(0, 1, { combo: 3, backToBack: true });
    expect(none).toEqual({ points: 0, combo: -1, backToBack: true });
  });

  it("adds 50 x combo x level for chained clears", () => {
    const c0 = lineClearAward(1, 2, fresh);
    expect(c0.points).toBe(200);
    const c1 = lineClearAward(1, 2, c0);
    expect(c1.points).toBe(200 + 50 * 1 * 2);
    const c2 = lineClearAward(2, 2, c1);
    expect(c2.points).toBe(600 + 50 * 2 * 2);
  });

  it("always produces integer points", () => {
    let state = fresh;
    for (let i = 0; i < 500; i++) {
      const award = lineClearAward((i * 7) % 5, 1 + (i % 15), state);
      expect(Number.isInteger(award.points)).toBe(true);
      state = award;
    }
  });
});
