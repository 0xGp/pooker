"use client";

import "./cipherfleet.css";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { cipherfleet } from "@skill-arena/engine";
import { CloseIcon, KeycapIcon, TrophyIcon } from "../icons";
import { MuteButton } from "../MuteButton";

type Phase = "map" | "battle" | "over";

const RELICS = [
  { id: 0, title: "Gem of Silence", blurb: "Seal your fleet. Steal digits. Open the first Relic." },
  { id: 1, title: "Gem of Fog", blurb: "The explorer sees only hit or miss — never your hull." },
  { id: 2, title: "Gem of Proof", blurb: "Solve the Relic Sudoku from stolen clues, or sink them." },
] as const;

function seedFrom(n: number): Uint8Array {
  const s = new Uint8Array(32);
  globalThis.crypto.getRandomValues(s);
  s[0] = (s[0] ?? 0) ^ n;
  return s;
}

function cellClass(col: number, row: number, extra: string): string {
  return ["cf-cell", col % 3 === 2 ? "cf-cell--edge-r" : "", row % 3 === 2 ? "cf-cell--edge-b" : "", extra]
    .filter(Boolean)
    .join(" ");
}

export function CipherfleetGame() {
  const [phase, setPhase] = useState<Phase>("map");
  const [relic, setRelic] = useState(0);
  const [cleared, setCleared] = useState<boolean[]>([false, false, false]);
  const [match, setMatch] = useState<InstanceType<typeof cipherfleet.CipherfleetMatch> | null>(null);
  const [log, setLog] = useState<string>("Pick a Relic Gem to start the mock simulator.");
  const [enemyView, setEnemyView] = useState<Uint8Array>(() => new Uint8Array(cipherfleet.CELLS));
  const [playerDamage, setPlayerDamage] = useState<Uint8Array>(() => new Uint8Array(cipherfleet.CELLS));
  const [relicGrid, setRelicGrid] = useState<Uint8Array>(() => new Uint8Array(cipherfleet.CELLS));
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState("Idle");
  const [tick, setTick] = useState(0);
  const [lastEnemyCell, setLastEnemyCell] = useState<number | null>(null);
  const [lastPlayerCell, setLastPlayerCell] = useState<number | null>(null);
  const [shots, setShots] = useState(0);

  const startNode = useCallback((node: number) => {
    const playerShips = cipherfleet.autoPlaceShips(seedFrom(10 + node));
    const next = cipherfleet.CipherfleetMatch.start(seedFrom(20 + node), seedFrom(30 + node), playerShips);
    setMatch(next);
    setRelic(node);
    setEnemyView(new Uint8Array(cipherfleet.CELLS));
    setPlayerDamage(new Uint8Array(cipherfleet.CELLS));
    setRelicGrid(new Uint8Array(cipherfleet.CELLS));
    setPhase("battle");
    setTick(0);
    setShots(0);
    setLastEnemyCell(null);
    setLastPlayerCell(null);
    setLog(`${RELICS[node]!.title}: fleets sealed locally. Click the fog grid to fire. Hits steal Sudoku digits.`);
    setStatus("Your shot");
  }, []);

  const endMatch = (m: InstanceType<typeof cipherfleet.CipherfleetMatch>) => {
    setPhase("over");
    if (m.state.winner === "player") {
      setCleared((c) => c.map((v, i) => (i === relic ? true : v)));
      setLog(m.state.win === "relic" ? "Relic Sudoku solved. Gem claimed." : "Enemy fleet sunk. Gem claimed.");
    } else {
      setLog("Your fleet was destroyed. Replay this Gem.");
    }
    setStatus(m.state.winner === "player" ? "Victory" : "Defeat");
  };

  const onFire = (row: number, col: number) => {
    if (!match || match.state.phase !== "battle" || match.state.turn !== "attacker") return;
    const shot = match.playerFire(row, col);
    if (shot.result === "repeat") return;
    const cell = row * cipherfleet.BOARD + col;
    setLastEnemyCell(cell);
    setShots((n) => n + 1);
    setEnemyView((prev) => {
      const next = prev.slice();
      if (shot.result === "miss") next[cell] = 10;
      else next[cell] = shot.digit;
      return next;
    });
    if (shot.result === "hit" || shot.result === "sunk") {
      setRelicGrid((prev) => {
        const next = prev.slice();
        next[cell] = shot.digit;
        return next;
      });
      setLog(
        shot.result === "sunk"
          ? `Sunk! Digit ${shot.digit} unlocked on the Relic.`
          : `Hit! Digit ${shot.digit} stolen for the Relic.`,
      );
    } else {
      setLog("Miss — water only. No digit.");
    }
    if (match.state.winner) {
      endMatch(match);
      return;
    }
    const reply = match.enemyFire((free) => free[(relic * 19 + free.length * 3 + shots) % free.length]!);
    if (reply.cell >= 0) {
      setLastPlayerCell(reply.cell);
      setPlayerDamage((prev) => {
        const next = prev.slice();
        next[reply.cell] = reply.result === "miss" ? 1 : 2;
        return next;
      });
    }
    if (reply.result === "hit" || reply.result === "sunk") {
      setLog((prev) => `${prev} · Enemy ${reply.result} your hull.`);
    } else {
      setLog((prev) => `${prev} · Enemy missed.`);
    }
    setTick((t) => t + 1);
    if (match.state.winner) endMatch(match);
    else setStatus("Your shot");
  };

  const onRelicDigit = (digit: number) => {
    if (!match || match.state.phase !== "battle") return;
    setRelicGrid((prev) => {
      const next = prev.slice();
      if (match.relicClues[selected]) return prev;
      next[selected] = digit;
      return next;
    });
  };

  const clearGuess = () => {
    if (!match || match.state.phase !== "battle") return;
    if (match.relicClues[selected]) return;
    setRelicGrid((prev) => {
      const next = prev.slice();
      next[selected] = 0;
      return next;
    });
  };

  const trySolve = () => {
    if (!match) return;
    if (match.submitRelic(relicGrid)) endMatch(match);
    else setLog("Not the Relic solution yet. Steal more digits by hitting ships, or keep filling the grid.");
  };

  /** Simulator-only shortcut so you can see the Relic win path without grinding every cell. */
  const mockFillRelic = () => {
    if (!match || phase !== "battle") return;
    setRelicGrid(match.enemySolution.slice());
    setLog("MOCK filled the Relic with the enemy solution. Press Claim Relic to win via puzzle path.");
  };

  const cluesStolen = useMemo(() => {
    if (!match) return 0;
    void tick;
    let n = 0;
    for (let i = 0; i < cipherfleet.CELLS; i++) if (match.relicClues[i]) n++;
    return n;
  }, [match, tick]);

  const playerHullLeft = match?.player.hullRemaining ?? 0;
  const enemyHullLeft = match?.enemy.hullRemaining ?? 0;

  return (
    <div className="play">
      <section className="win play__window" aria-labelledby="cf-title">
        <div className="win__title">
          <TrophyIcon size={16} />
          <h1 id="cf-title">Cipherfleet · Mock Simulator</h1>
          <MuteButton />
          <Link href="/" className="title-btn" aria-label="Back to lobby" title="Back to lobby">
            <CloseIcon />
          </Link>
        </div>
        <div className="play__body">
          <div className="cf-banner">
            <span className="cf-banner__badge">Mock · No FHE</span>
            <span className="cf-banner__text">
              Local engine only. Same rules as Season 5: fog war + Relic Sudoku. Sepolia encrypt later.
            </span>
          </div>

          <p className="cf-story">
            Two games, one screen: fire into the fog to steal digits, then solve the Relic Sudoku — or sink the fleet.
          </p>

          <div className="cf-map" aria-label="Relic Gem nodes">
            {RELICS.map((node) => (
              <button
                key={node.id}
                type="button"
                className="cf-node"
                data-active={relic === node.id && phase !== "map"}
                data-done={cleared[node.id] === true}
                onClick={() => startNode(node.id)}
              >
                <div className="cf-node__title">{node.title}</div>
                <div className="cf-node__blurb">{cleared[node.id] ? "Cleared — replay anytime" : node.blurb}</div>
              </button>
            ))}
          </div>

          {phase === "map" && (
            <p className="muted">Click any Gem. Fleets auto-seal so you can play the loop immediately.</p>
          )}

          {(phase === "battle" || phase === "over") && match && (
            <div className="cf-stage">
              {phase === "over" && (
                <p className="cf-over" role="status">
                  {status}: {log}
                </p>
              )}

              <div className="cf-stats" aria-label="Match stats">
                <div className="cf-stat">
                  <strong>{status}</strong>
                  <span>Status</span>
                </div>
                <div className="cf-stat">
                  <strong>
                    {enemyHullLeft}/{cipherfleet.SHIP_CELLS}
                  </strong>
                  <span>Enemy hull</span>
                </div>
                <div className="cf-stat">
                  <strong>
                    {playerHullLeft}/{cipherfleet.SHIP_CELLS}
                  </strong>
                  <span>Your hull</span>
                </div>
                <div className="cf-stat">
                  <strong>{cluesStolen}</strong>
                  <span>Digits stolen</span>
                </div>
                <div className="cf-stat">
                  <strong>{shots}</strong>
                  <span>Your shots</span>
                </div>
                <div className="cf-stat">
                  <button type="button" className="btn btn--primary" onClick={() => startNode(relic)}>
                    {phase === "over" ? "Replay Gem" : "Restart"}
                  </button>
                </div>
              </div>

              <p className="cf-log" role="status">
                {log}
              </p>

              <section className="cf-panel" aria-labelledby="cf-war-title">
                <div className="cf-panel__head">
                  <h2 id="cf-war-title" className="cf-panel__title">
                    1 · Fog Battleship
                  </h2>
                  <span className="cf-panel__hint">Click fog cells to fire. Enemy answers every shot.</span>
                </div>
                <div className="cf-boards">
                  <div className="cf-board-wrap">
                    <div className="cf-board-label">Fog grid · enemy (click to shoot)</div>
                    <div className="cf-grid" role="grid" aria-label="Enemy fog grid">
                      {Array.from({ length: cipherfleet.CELLS }, (_, i) => {
                        const row = (i / cipherfleet.BOARD) | 0;
                        const col = i % cipherfleet.BOARD;
                        const v = enemyView[i]!;
                        const extra =
                          v === 0 ? "is-fog" : v === 10 ? "is-miss" : v > 0 ? "is-hit" : "is-fog";
                        const last = lastEnemyCell === i ? "is-last" : "";
                        return (
                          <button
                            key={i}
                            type="button"
                            className={cellClass(col, row, `${extra} ${last}`)}
                            disabled={phase !== "battle"}
                            aria-label={`Fire row ${row + 1} col ${col + 1}`}
                            onClick={() => onFire(row, col)}
                          >
                            {v > 0 && v < 10 ? v : v === 10 ? "·" : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="cf-board-wrap">
                    <div className="cf-board-label">Your sealed fleet · damage only</div>
                    <div className="cf-grid" aria-label="Your fleet">
                      {Array.from({ length: cipherfleet.CELLS }, (_, i) => {
                        const row = (i / cipherfleet.BOARD) | 0;
                        const col = i % cipherfleet.BOARD;
                        const hull = match.player.hull[i]!;
                        const dmg = playerDamage[i]!;
                        let extra = "is-water";
                        if (hull && dmg === 2) extra = "is-hull-hit";
                        else if (hull) extra = "is-hull";
                        else if (dmg === 1) extra = "is-miss";
                        const last = lastPlayerCell === i ? "is-last" : "";
                        return (
                          <div key={i} className={cellClass(col, row, `${extra} ${last}`)}>
                            {hull && dmg === 2 ? "✕" : hull ? "■" : dmg === 1 ? "·" : ""}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className="cf-legend">
                  <span>
                    <i className="cf-swatch cf-swatch--fog" /> Fog
                  </span>
                  <span>
                    <i className="cf-swatch cf-swatch--miss" /> Miss
                  </span>
                  <span>
                    <i className="cf-swatch cf-swatch--hit" /> Hit + digit
                  </span>
                  <span>
                    <i className="cf-swatch cf-swatch--hull" /> Your hull
                  </span>
                  <span>
                    <i className="cf-swatch cf-swatch--damage" /> Hull hit
                  </span>
                </div>
              </section>

              <section className="cf-panel" aria-labelledby="cf-relic-title">
                <div className="cf-panel__head">
                  <h2 id="cf-relic-title" className="cf-panel__title">
                    2 · Relic Sudoku
                  </h2>
                  <span className="cf-panel__hint">Stolen hit digits lock in cream. Fill the rest, then Claim Relic.</span>
                </div>
                <div className="cf-relic-row">
                  <div className="cf-board-wrap">
                    <div className="cf-grid" role="grid" aria-label="Relic Sudoku">
                      {Array.from({ length: cipherfleet.CELLS }, (_, i) => {
                        const row = (i / cipherfleet.BOARD) | 0;
                        const col = i % cipherfleet.BOARD;
                        const stolen = match.relicClues[i]!;
                        const val = relicGrid[i]!;
                        const extra = stolen ? "is-clue" : val ? "is-guess" : "is-water";
                        return (
                          <button
                            key={i}
                            type="button"
                            className={cellClass(col, row, `${extra} ${selected === i ? "is-selected" : ""}`)}
                            disabled={phase !== "battle"}
                            onClick={() => setSelected(i)}
                          >
                            {val || ""}
                          </button>
                        );
                      })}
                    </div>
                    <div className="cf-legend">
                      <span>
                        <i className="cf-swatch cf-swatch--clue" /> Locked clue from hit
                      </span>
                    </div>
                  </div>
                  <div className="cf-pad">
                    <div className="cf-pad__keys">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                        <button
                          key={d}
                          type="button"
                          className="btn sudoku-pad__key"
                          disabled={phase !== "battle"}
                          onClick={() => onRelicDigit(d)}
                        >
                          {d}
                        </button>
                      ))}
                      <button type="button" className="btn" disabled={phase !== "battle"} onClick={clearGuess}>
                        Clear
                      </button>
                    </div>
                    <button type="button" className="btn btn--primary" disabled={phase !== "battle"} onClick={trySolve}>
                      Claim Relic
                    </button>
                    <button type="button" className="btn" disabled={phase !== "battle"} onClick={mockFillRelic}>
                      MOCK fill Relic (see puzzle win)
                    </button>
                    <p className="muted" style={{ margin: 0, fontSize: 11 }}>
                      Honest path: steal digits by hitting ships. Mock fill is simulator-only.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
        <div className="win__statusbar">
          <span>Rules {cipherfleet.CIPHERFLEET_RULESET_ID}</span>
          <span>Mock simulator · no Sepolia</span>
          <span>Season 5 preview</span>
        </div>
      </section>
      <section className="win play__controls" aria-labelledby="cf-help">
        <div className="win__title">
          <KeycapIcon />
          <h2 id="cf-help">How to play this mock</h2>
        </div>
        <div className="win__body">
          <ol className="muted controls-scoring" style={{ margin: 0, paddingLeft: 18 }}>
            <li>Pick a Gem — fleets auto-seal.</li>
            <li>Click fog cells. Hit = digit on Relic. Miss = water.</li>
            <li>Watch your fleet take return fire.</li>
            <li>Win by sinking all enemy hull, or Claim Relic with a full correct Sudoku.</li>
          </ol>
        </div>
      </section>
    </div>
  );
}
