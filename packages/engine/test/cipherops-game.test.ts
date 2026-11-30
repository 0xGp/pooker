import { describe, expect, it } from "vitest";
import { CipheropsMission, CODE_LEN, MAX_GUESSES } from "../src/cipherops";

describe("cipherops mastermind", () => {
  it("scores a perfect guess as cleared with power", () => {
    const m = CipheropsMission.start(42);
    m.acceptBriefing();
    const code = m.debugCode();
    const row = m.submitGuess(code);
    expect(row.hint.black).toBe(CODE_LEN);
    expect(m.state.phase).toBe("cleared");
    expect(m.state.power).toBeGreaterThan(0);
  });

  it("fails after max wrong guesses", () => {
    const m = CipheropsMission.start(7);
    m.acceptBriefing();
    const code = m.debugCode();
    const wrong = code.map((c) => (c % 6) + 1);
    // ensure not accidentally correct
    const guess = wrong.every((v, i) => v === code[i]) ? code.map((_, i) => ((code[i]! % 6) + 1)) : wrong;
    for (let i = 0; i < MAX_GUESSES; i++) {
      m.submitGuess(guess);
    }
    expect(m.state.phase).toBe("failed");
    expect(m.state.power).toBe(0);
  });

  it("counts black and white pegs", () => {
    const m = CipheropsMission.start(99);
    m.acceptBriefing();
    // Force known code via seed search is hard — use debug
    const code = [...m.debugCode()];
    // swap last two if different to create white pegs
    const guess = [...code];
    if (guess[2] !== guess[3]) {
      const t = guess[2]!;
      guess[2] = guess[3]!;
      guess[3] = t;
      const row = m.submitGuess(guess);
      expect(row.hint.black + row.hint.white).toBe(CODE_LEN);
      expect(row.hint.black).toBeLessThan(CODE_LEN);
    } else {
      const row = m.submitGuess(guess);
      expect(row.hint.black).toBe(CODE_LEN);
    }
  });
});
