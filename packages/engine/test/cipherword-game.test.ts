import { describe, expect, it } from "vitest";
import {
  CipherwordMatch,
  LESSONS,
  MAX_GUESSES,
  TRACKS,
  lessonsFor,
  scoreGuess,
  WORD_LEN,
} from "../src/cipherword";

describe("cipherword", () => {
  it("scores greens and yellows with duplicates", () => {
    expect(scoreGuess("AABBB", "AACCC")).toEqual(["green", "green", "gray", "gray", "gray"]);
    expect(scoreGuess("AABBB", "CCAAA")).toEqual(["gray", "gray", "yellow", "yellow", "gray"]);
  });

  it("curriculum words are all length 5", () => {
    for (const lesson of LESSONS) {
      expect(lesson.word.length, lesson.word).toBe(WORD_LEN);
      expect(lesson.hints.length).toBeGreaterThan(0);
    }
    for (const t of TRACKS) {
      expect(lessonsFor(t.id).length).toBeGreaterThan(0);
    }
  });

  it("wins on exact guess and grants power", () => {
    const m = CipherwordMatch.start(3, "easy");
    expect(m.state.answer).toBeNull();
    m.submit(m.debugAnswer());
    expect(m.state.phase).toBe("won");
    expect(m.state.power).toBeGreaterThan(0);
    expect(m.state.answer).toBe(m.debugAnswer());
    expect(m.state.meaning).toBeTruthy();
  });

  it("allowHint teaches without dumping the plaintext answer", () => {
    const m = CipherwordMatch.start(7, "medium");
    const hint = m.allowHint();
    expect(hint.text.trim().toUpperCase()).not.toBe(m.debugAnswer());
    expect(hint.text.length).toBeGreaterThan(20);
    expect(m.state.hintsLeft).toBe(m.state.hintBudget - 1);
    expect(() => {
      while (m.state.hintsLeft > 0) m.allowHint();
      m.allowHint();
    }).toThrow(/ACL/);
  });

  it("doc graph connects for free and never leaks the answer mid-hunt", () => {
    const m = CipherwordMatch.start(2, "easy");
    expect(m.state.graph.openCount).toBe(2);
    const mid = m.state.graph.nodes.find((n) => n.reachable);
    expect(mid).toBeTruthy();
    const opened = m.connectNode(mid!.id);
    expect(opened.blurb.toUpperCase()).not.toBe(m.debugAnswer());
    expect(m.state.graph.openCount).toBe(3);
    expect(m.state.answer).toBeNull();
  });

  it("loses after max wrong guesses", () => {
    const m = CipherwordMatch.start(5, "easy");
    const answer = m.debugAnswer();
    const wrong = answer === "TOKEN" ? "VAULT" : "TOKEN";
    for (let i = 0; i < MAX_GUESSES; i++) m.submit(wrong);
    expect(m.state.phase).toBe("lost");
    expect(m.state.power).toBe(0);
  });

  it("rejects bad length", () => {
    const m = CipherwordMatch.start(1, "hard");
    expect(() => m.submit("HI")).toThrow();
    expect(WORD_LEN).toBe(5);
  });
});
