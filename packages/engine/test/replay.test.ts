import { describe, expect, it } from "vitest";
import fixture from "../fixtures/tetris-vectors.json";
import { seedFromLabel, tetris } from "../src/index";
import { VECTOR_SPECS, computeVector, generatePlannerTetrisLog, generateScriptedTetrisLog } from "../src/testing/index";

const { verifyTetrisRun, validateTetrisLog, replayTetris, MAX_EVENTS, RUN_TICKS, Key } = tetris;
type InputEvent = tetris.InputEvent;

const SEED = seedFromLabel("replay-tests");
const LOG = generatePlannerTetrisLog(SEED, "replay-tests");
const RESULT = (() => {
  const r = replayTetris(SEED, LOG);
  if (!r.ok) throw new Error(r.reason);
  return r.value;
})();
const CLAIM = { score: RESULT.score, hash: RESULT.hash };

function withEvents(events: readonly (readonly unknown[])[]): unknown {
  return { v: 1, ruleset: "tetris-v1", events };
}

function expectRejected(rawLog: unknown, claim = CLAIM, reason?: string): void {
  const r = verifyTetrisRun(SEED, rawLog, claim);
  expect(r.ok).toBe(false);
  if (!r.ok && reason) expect(r.reason).toContain(reason);
}

describe("golden vectors (Node)", () => {
  it("the fixture covers every spec", () => {
    expect(fixture.vectors.map((v) => v.spec)).toEqual(VECTOR_SPECS);
  });

  for (const vector of fixture.vectors) {
    it(`reproduces ${vector.spec.player}/${vector.spec.script}`, () => {
      expect(computeVector(vector.spec as (typeof VECTOR_SPECS)[number])).toEqual(vector.expected);
    });
  }

  it("includes full-length runs with line clears and early top-outs", () => {
    const reasons = new Set(fixture.vectors.map((v) => v.expected.endReason));
    expect(reasons.has("time")).toBe(true);
    expect(reasons.has("block-out")).toBe(true);
    expect(fixture.vectors.some((v) => v.expected.lines >= 100)).toBe(true);
  });
});

describe("verifyTetrisRun accepts genuine runs", () => {
  it("accepts the original log and claim", () => {
    const r = verifyTetrisRun(SEED, LOG, CLAIM);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.ticks).toBe(RUN_TICKS);
  });

  it("accepts the log after a JSON round trip", () => {
    expect(verifyTetrisRun(SEED, JSON.parse(JSON.stringify(LOG)), CLAIM).ok).toBe(true);
  });

  it("is deterministic across repeated replays", () => {
    const again = replayTetris(SEED, LOG);
    expect(again.ok && again.value).toEqual(RESULT);
  });
});

describe("verifyTetrisRun rejects tampering", () => {
  it("rejects an inflated or deflated score", () => {
    expectRejected(LOG, { ...CLAIM, score: CLAIM.score + 1 }, "score mismatch");
    expectRejected(LOG, { ...CLAIM, score: CLAIM.score - 1 }, "score mismatch");
    expectRejected(LOG, { ...CLAIM, score: 9_999_999 }, "score mismatch");
  });

  it("rejects a forged state hash", () => {
    expectRejected(LOG, { ...CLAIM, hash: "00000000" }, "hash mismatch");
  });

  it("rejects the log replayed against a different seed", () => {
    const r = verifyTetrisRun(seedFromLabel("other"), LOG, CLAIM);
    expect(r.ok).toBe(false);
  });

  it("rejects dropped, inserted or altered inputs", () => {
    const events = LOG.events;
    const hardDropIdx = events.findIndex((e) => e[1] === Key.HardDrop && e[2] === 1);
    const dropped = events.filter((_, i) => i !== hardDropIdx && i !== hardDropIdx + 1);
    expectRejected(withEvents(dropped));

    const t = events[100]![0];
    const insertAt = events.findIndex((e) => e[0] > t);
    // A no-op input (for example a second Hold on the same piece) legitimately leaves
    // the result unchanged, so insert a hard drop, which always changes state.
    const inserted = [...events.slice(0, insertAt), [t, Key.HardDrop, 1], [t, Key.HardDrop, 0], ...events.slice(insertAt)];
    expectRejected(withEvents(inserted));

    const swapped = events.map((e, i): InputEvent => (i === hardDropIdx ? [e[0], Key.RotateCw, 1] : e));
    expectRejected(withEvents(swapped));
  });

  it("rejects events after the run ended", () => {
    const seed = seedFromLabel("early-end");
    const log = generateScriptedTetrisLog(seed, "early-end", 60);
    const replay = replayTetris(seed, log);
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.value.endReason).not.toBe("time");
    let leftDown = 0;
    for (const e of log.events) if (e[1] === Key.Left) leftDown = e[2];
    const tail: InputEvent = [replay.value.ticks + 5, Key.Left, leftDown === 1 ? 0 : 1];
    const extended = withEvents([...log.events, tail]);
    expect(validateTetrisLog(extended).ok).toBe(true);
    const claim = { score: replay.value.score, hash: replay.value.hash };
    expectRejected(extended, claim, "after the run ended");
  });
});

describe("validateTetrisLog rejects malformed logs", () => {
  const cases: [string, unknown, string][] = [
    ["null", null, "object"],
    ["array", [], "object"],
    ["string", "{}", "object"],
    ["wrong version", { v: 2, ruleset: "tetris-v1", events: [] }, "version"],
    ["wrong ruleset", { v: 1, ruleset: "tetris-v0", events: [] }, "ruleset"],
    ["events not array", { v: 1, ruleset: "tetris-v1", events: {} }, "array"],
    ["event as object", withEvents([{ t: 0, k: 0, d: 1 } as unknown as unknown[]]), "[tick, key, down]"],
    ["short tuple", withEvents([[0, 0]]), "[tick, key, down]"],
    ["negative tick", withEvents([[-1, 0, 1]]), "tick"],
    ["fractional tick", withEvents([[1.5, 0, 1]]), "tick"],
    ["tick past run", withEvents([[RUN_TICKS, 0, 1]]), "tick"],
    ["string tick", withEvents([["3", 0, 1]]), "tick"],
    ["unknown key", withEvents([[0, 7, 1]]), "key"],
    ["negative key", withEvents([[0, -1, 1]]), "key"],
    ["bad down flag", withEvents([[0, 0, 2]]), "down"],
    ["boolean down flag", withEvents([[0, 0, true]]), "down"],
    ["decreasing ticks", withEvents([[5, 0, 1], [4, 0, 0]]), "decrease"],
    ["double press", withEvents([[0, 0, 1], [1, 0, 1]]), "state"],
    ["release without press", withEvents([[0, 3, 0]]), "state"],
  ];

  for (const [name, raw, reason] of cases) {
    it(name, () => {
      const r = validateTetrisLog(raw);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toContain(reason);
    });
  }

  it("rejects more than MAX_EVENTS events", () => {
    const events: InputEvent[] = [];
    for (let i = 0; i <= MAX_EVENTS; i++) events.push([Math.floor(i / 2), Key.Left, i % 2 === 0 ? 1 : 0]);
    const r = validateTetrisLog(withEvents(events));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("too many events");
  });

  it("rejects more than 14 events in one tick", () => {
    const events: InputEvent[] = [];
    for (let i = 0; i < 16; i++) events.push([0, (i % 7) as tetris.Key, i < 7 || i >= 14 ? 1 : 0]);
    const r = validateTetrisLog(withEvents(events));
    expect(r.ok).toBe(false);
  });
});
