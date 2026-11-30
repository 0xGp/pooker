import { describe, expect, it } from "vitest";
import { cipherfleet } from "../src/index";

function seed(n: number): Uint8Array {
  const s = new Uint8Array(32);
  s[0] = n;
  s[1] = n * 3;
  s[31] = 255 - n;
  return s;
}

describe("cipherfleet", () => {
  it("auto-places a legal fleet and accepts fire", () => {
    const ships = cipherfleet.autoPlaceShips(seed(1));
    expect(ships).toHaveLength(cipherfleet.SHIP_LENGTHS.length);
    const board = cipherfleet.FleetBoard.fromSeedAndShips(seed(1), ships);
    expect(board.ok).toBe(true);
    if (!board.ok) return;
    expect(board.board.hullRemaining).toBe(cipherfleet.SHIP_CELLS);
    let hits = 0;
    for (let i = 0; i < cipherfleet.CELLS; i++) {
      const r = (i / cipherfleet.BOARD) | 0;
      const c = i % cipherfleet.BOARD;
      const shot = board.board.fire(r, c);
      if (shot.result === "hit" || shot.result === "sunk") hits++;
    }
    expect(hits).toBe(cipherfleet.SHIP_CELLS);
    expect(board.board.fleetDestroyed()).toBe(true);
  });

  it("match: relic solve wins without sinking", () => {
    const playerShips = cipherfleet.autoPlaceShips(seed(2));
    const match = cipherfleet.CipherfleetMatch.start(seed(2), seed(3), playerShips);
    expect(match.submitRelic(match.enemySolution)).toBe(true);
    expect(match.state.win).toBe("relic");
    expect(match.state.winner).toBe("player");
  });

  it("match: hits fill relic clues", () => {
    const playerShips = cipherfleet.autoPlaceShips(seed(4));
    const match = cipherfleet.CipherfleetMatch.start(seed(4), seed(5), playerShips);
    let found = false;
    for (let i = 0; i < cipherfleet.CELLS && !found; i++) {
      const r = (i / cipherfleet.BOARD) | 0;
      const c = i % cipherfleet.BOARD;
      const shot = match.playerFire(r, c);
      if (shot.result === "hit" || shot.result === "sunk") {
        expect(shot.digit).toBeGreaterThan(0);
        expect(match.relicClues[i]).toBe(shot.digit);
        found = true;
      } else if (shot.result === "miss" && match.state.turn === "defender") {
        match.enemyFire((free) => free[0]!);
      }
    }
    expect(found).toBe(true);
  });
});
