import { describe, expect, it } from "vitest";
import { CipherdraftMatch, RELICS, ROUNDS } from "../src/cipherdraft";

describe("cipherdraft", () => {
  it("runs four sealed rounds and ends with a winner or draw", () => {
    const m = CipherdraftMatch.start(42);
    for (let i = 0; i < ROUNDS; i++) {
      const rem = m.state.remaining;
      expect(rem.length).toBeGreaterThan(0);
      m.lockPlayer({ relicId: rem[rem.length - 1]!, priority: 50 + i });
      m.lockCpu();
      m.resolve();
    }
    expect(m.state.phase).toBe("over");
    expect(m.state.winner).not.toBeNull();
    expect(m.state.history).toHaveLength(ROUNDS);
  });

  it("awards the card to higher priority on collision", () => {
    const m = CipherdraftMatch.start(7);
    const ranked = m.state.remaining
      .slice()
      .sort((a, b) => RELICS[b]!.power - RELICS[a]!.power || a - b);
    const cpuTarget = ranked[0]!; // odd round: CPU takes top
    m.lockPlayer({ relicId: cpuTarget, priority: 99 });
    const cpu = m.lockCpu();
    expect(cpu.relicId).toBe(cpuTarget);
    const r = m.resolve();
    expect(r.collided).toBe(true);
    expect(r.playerGot).toBe(cpuTarget);
    expect(r.cpuGot).toBeNull();
    expect(m.state.playerHand).toContain(cpuTarget);
  });

  it("gives both relics when picks differ", () => {
    const m = CipherdraftMatch.start(99);
    const ranked = m.state.remaining
      .slice()
      .sort((a, b) => RELICS[b]!.power - RELICS[a]!.power || a - b);
    const cpuLikely = ranked[0]!;
    const other = ranked.find((id) => id !== cpuLikely)!;
    m.lockPlayer({ relicId: other, priority: 40 });
    m.lockCpu();
    const r = m.resolve();
    expect(r.collided).toBe(false);
    expect(r.playerGot).toBe(other);
    expect(r.cpuGot).not.toBeNull();
  });
});
