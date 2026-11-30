import { describe, expect, it } from "vitest";
import { CipherunMatch } from "../src/cipherun";

describe("cipherun", () => {
  it("starts ready and runs", () => {
    const m = CipherunMatch.start(1);
    expect(m.state.phase).toBe("ready");
    m.begin();
    expect(m.state.phase).toBe("running");
    m.tick(0.1);
    expect(m.state.distance).toBeGreaterThan(0);
  });

  it("moves between lanes", () => {
    const m = CipherunMatch.start(2);
    m.begin();
    m.move(-1);
    expect(m.state.lane).toBe(0);
    m.move(1);
    expect(m.state.lane).toBe(1);
  });

  it("cloak drains while on", () => {
    const m = CipherunMatch.start(3);
    m.begin();
    m.setCloak(true);
    const before = m.state.energy;
    m.tick(1);
    expect(m.state.energy).toBeLessThan(before);
  });
});
