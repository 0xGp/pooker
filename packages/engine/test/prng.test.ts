import { describe, expect, it } from "vitest";
import { Sfc32, parseSeedHex, seedFromLabel, isSeedHex } from "../src/index";

/** Reference sfc32, transcribed from bryc/code jshash/PRNGs.md, returning the raw uint32. */
function referenceSfc32(a: number, b: number, c: number, d: number): () => number {
  return () => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
}

describe("Sfc32", () => {
  it("matches the reference implementation after the 15-output warm-up", () => {
    const words = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 0x12345678] as const;
    const ref = referenceSfc32(...words);
    for (let i = 0; i < 15; i++) ref();
    const rng = new Sfc32(...words);
    for (let i = 0; i < 1000; i++) expect(rng.nextU32()).toBe(ref());
  });

  it("reads seeds as big-endian words", () => {
    const seed = parseSeedHex(`0102030405060708090a0b0c0d0e0f10${"0".repeat(32)}`);
    const a = Sfc32.fromSeed(seed);
    const b = new Sfc32(0x01020304, 0x05060708, 0x090a0b0c, 0x0d0e0f10);
    expect(a.state()).toEqual(b.state());
  });

  it("nextInt stays in range and is roughly uniform", () => {
    const rng = Sfc32.fromSeed(parseSeedHex(seedFromLabel("uniform")));
    const counts = new Array<number>(7).fill(0);
    const n = 70_000;
    for (let i = 0; i < n; i++) {
      const v = rng.nextInt(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
      counts[v]!++;
    }
    const expected = n / 7;
    const chiSquare = counts.reduce((sum, c) => sum + ((c - expected) ** 2) / expected, 0);
    // 6 degrees of freedom: p = 0.001 critical value is ~22.46.
    expect(chiSquare).toBeLessThan(22.46);
  });

  it("rejects invalid ranges", () => {
    const rng = new Sfc32(1, 2, 3, 4);
    expect(() => rng.nextInt(0)).toThrow();
    expect(() => rng.nextInt(1.5)).toThrow();
    expect(() => rng.nextInt(2 ** 32 + 1)).toThrow();
    expect(rng.nextInt(1)).toBe(0);
  });
});

describe("seeds", () => {
  it("validates hex seeds strictly", () => {
    expect(isSeedHex("a".repeat(64))).toBe(true);
    expect(isSeedHex("A".repeat(64))).toBe(false);
    expect(isSeedHex("a".repeat(63))).toBe(false);
    expect(isSeedHex(`${"a".repeat(63)}g`)).toBe(false);
    expect(() => parseSeedHex("xyz")).toThrow();
  });

  it("derives stable, distinct seeds from labels", () => {
    expect(seedFromLabel("daily:2026-10-18")).toBe(seedFromLabel("daily:2026-10-18"));
    expect(seedFromLabel("daily:2026-10-18")).not.toBe(seedFromLabel("daily:2026-10-19"));
    expect(isSeedHex(seedFromLabel("anything"))).toBe(true);
  });
});
