"use client";

import "./cipherdraft.css";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cipherdraft } from "@skill-arena/engine";
import { CloseIcon, KeycapIcon, TrophyIcon } from "../icons";
import { MuteButton } from "../MuteButton";

export function CipherdraftGame() {
  const [match, setMatch] = useState(() => cipherdraft.CipherdraftMatch.start((Date.now() & 0xffff) || 1));
  const [selected, setSelected] = useState<number | null>(null);
  const [priority, setPriority] = useState(50);
  const [log, setLog] = useState("Pick a Relic and set priority. Lock seals your pick — CPU cannot see it.");
  const [tick, setTick] = useState(0);

  const state = useMemo(() => {
    void tick;
    return match.state;
  }, [match, tick]);

  const restart = () => {
    const next = cipherdraft.CipherdraftMatch.start(((Date.now() * 7) & 0xffff) || 3);
    setMatch(next);
    setSelected(null);
    setPriority(50);
    setTick(0);
    setLog("New draft. Seal a pick before the CPU locks.");
  };

  const onLock = () => {
    if (state.phase !== "pick" || selected === null) return;
    if (!state.remaining.includes(selected)) {
      setLog("That Relic is already taken.");
      return;
    }
    try {
      match.lockPlayer({ relicId: selected, priority });
      match.lockCpu();
      const result = match.resolve();
      setSelected(null);
      setTick((t) => t + 1);
      setLog(result.note);
    } catch (err) {
      setLog(err instanceof Error ? err.message : "Could not lock.");
    }
  };

  const catalog = match.catalog;

  return (
    <div className="play">
      <section className="win play__window" aria-labelledby="cd-title">
        <div className="win__title">
          <TrophyIcon size={16} />
          <h1 id="cd-title">Cipherdraft · Sealed Draft</h1>
          <MuteButton />
          <Link href="/" className="title-btn" aria-label="Back to lobby" title="Back to lobby">
            <CloseIcon />
          </Link>
        </div>
        <div className="play__body">
          <div className="cd-banner">
            <span className="cd-banner__badge">Mock · No FHE</span>
            <span>Simultaneous sealed picks. If picks were public before lock, the draft is dead.</span>
          </div>
          <p className="cd-story">
            Public Relic pool. Private picks + priority. Collision → higher priority wins the card. Four rounds. Highest
            power sum wins.
          </p>

          {state.phase === "over" && (
            <p className="cd-over" role="status">
              {state.winner === "player" ? "You win the draft." : state.winner === "cpu" ? "CPU wins the draft." : "Draw."}{" "}
              Final {state.playerScore}–{state.cpuScore}.
            </p>
          )}

          <div className="cd-stats">
            <div className="cd-stat">
              <strong>
                {state.round}/{cipherdraft.ROUNDS}
              </strong>
              <span>Round</span>
            </div>
            <div className="cd-stat">
              <strong>{state.playerScore}</strong>
              <span>Your power</span>
            </div>
            <div className="cd-stat">
              <strong>{state.cpuScore}</strong>
              <span>CPU power</span>
            </div>
            <div className="cd-stat">
              <button type="button" className="btn btn--primary" onClick={restart}>
                New draft
              </button>
            </div>
          </div>

          <p className="cd-log" role="status">
            {log}
            {match.playerLocked ? <span className="cd-seal">Sealed</span> : null}
          </p>

          <div className="cd-pool" aria-label="Relic pool">
            {catalog.map((relic) => {
              const taken = !state.remaining.includes(relic.id);
              return (
                <button
                  key={relic.id}
                  type="button"
                  className="cd-card"
                  data-selected={selected === relic.id}
                  data-taken={taken}
                  disabled={state.phase !== "pick" || taken}
                  onClick={() => setSelected(relic.id)}
                >
                  <div className="cd-card__name">{relic.name}</div>
                  <div className="cd-card__power">Power {relic.power}</div>
                  <div className="cd-card__blurb">{taken ? "Taken" : relic.blurb}</div>
                </button>
              );
            })}
          </div>

          {state.phase === "pick" && (
            <div className="cd-controls">
              <label>
                Sealed priority (collision breaker)
                <input
                  type="range"
                  min={cipherdraft.MIN_PRIORITY}
                  max={cipherdraft.MAX_PRIORITY}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                />
                <strong>{priority}</strong>
              </label>
              <button type="button" className="btn btn--primary" disabled={selected === null} onClick={onLock}>
                Lock sealed pick
              </button>
            </div>
          )}

          <div className="cd-hands">
            <div className="cd-hand">
              <h3>Your hand</h3>
              {state.playerHand.length === 0 && <span className="muted">Empty</span>}
              {state.playerHand.map((id) => (
                <span key={`p-${id}`} className="cd-chip">
                  {catalog[id]!.name} · {catalog[id]!.power}
                </span>
              ))}
            </div>
            <div className="cd-hand">
              <h3>CPU hand</h3>
              {state.cpuHand.length === 0 && <span className="muted">Empty</span>}
              {state.cpuHand.map((id) => (
                <span key={`c-${id}`} className="cd-chip">
                  {catalog[id]!.name} · {catalog[id]!.power}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="win__statusbar">
          <span>Rules {cipherdraft.CIPHERDRAFT_RULESET_ID}</span>
          <span>Mock simulator · no Sepolia</span>
          <span>Season 5 sealed draft</span>
        </div>
      </section>
      <section className="win play__controls" aria-labelledby="cd-help">
        <div className="win__title">
          <KeycapIcon />
          <h2 id="cd-help">How FHE handles this</h2>
        </div>
        <div className="win__body">
          <p className="muted controls-scoring">
            On Sepolia, pick + priority are <code>euint8</code>. Collision uses <code>FHE.eq</code>; winner uses{" "}
            <code>FHE.gt</code> + <code>FHE.select</code>. Only assignment opens after both lock — never the live pick.
          </p>
        </div>
      </section>
    </div>
  );
}
