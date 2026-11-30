"use client";

import "./cipherun.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { cipherun } from "@skill-arena/engine";
import { useSound } from "../SoundProvider";

type Stage = "intro" | "play" | "over";

const LANE_TOP = ["16.66%", "50%", "83.33%"];

export function CipherunGame() {
  const { muted, toggleMuted, sfx } = useSound();
  const matchRef = useRef(cipherun.CipherunMatch.start());
  const [stage, setStage] = useState<Stage>("intro");
  const [tick, setTick] = useState(0);
  const [cloakHeld, setCloakHeld] = useState(false);
  const cloakHeldRef = useRef(false);

  const state = useMemo(() => {
    void tick;
    return matchRef.current.state;
  }, [tick]);

  const startRun = () => {
    sfx.unlock();
    matchRef.current = cipherun.CipherunMatch.start();
    matchRef.current.begin();
    setCloakHeld(false);
    cloakHeldRef.current = false;
    setStage("play");
    setTick((t) => t + 1);
    sfx.play("start");
  };

  useEffect(() => {
    if (stage !== "play") return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const m = matchRef.current;
      m.setCloak(cloakHeldRef.current);
      m.tick(dt);
      setTick((t) => t + 1);
      if (m.state.phase === "dead") {
        setStage("over");
        sfx.play("over");
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [stage, sfx]);

  useEffect(() => {
    if (stage !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        matchRef.current.move(-1);
        sfx.play("move");
        setTick((t) => t + 1);
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        matchRef.current.move(1);
        sfx.play("move");
        setTick((t) => t + 1);
      } else if (e.key === " " || e.key === "Shift") {
        e.preventDefault();
        cloakHeldRef.current = true;
        setCloakHeld(true);
        matchRef.current.setCloak(true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Shift") {
        cloakHeldRef.current = false;
        setCloakHeld(false);
        matchRef.current.setCloak(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
    };
  }, [stage, sfx]);

  return (
    <div className="cr">
      <div className="cr-top">
        <span className="cr-top__brand">CIPHERUN</span>
        <button
          type="button"
          className="cr-btn cr-btn--ghost"
          style={{ padding: "6px 10px", fontSize: 12 }}
          onClick={() => {
            toggleMuted();
            sfx.unlock();
          }}
        >
          {muted ? "SFX off" : "SFX"}
        </button>
      </div>

      {stage === "intro" && (
        <section className="cr-stage" aria-label="How Cipherun works">
          <h1 className="cr-title">Cipherun</h1>
          <p className="cr-lead">
            A privacy runner judges get in five seconds: you auto-run, dodge <strong>up / down</strong>, and hold{" "}
            <strong>FHE cloak</strong> to slip past public scanners.
          </p>

          <div className="cr-howto">
            <div className="cr-howto__row">
              <div className="cr-howto__icon is-up">↑ ↓</div>
              <div>
                <h3>Dodge walls with lanes</h3>
                <p>Arrow keys or W/S. Gray walls always hurt — move to another lane.</p>
              </div>
            </div>
            <div className="cr-howto__row">
              <div className="cr-howto__icon is-scan">EYE</div>
              <div>
                <h3>Red scanners = public chain</h3>
                <p>
                  They see you if you are in the clear. Same as an explorer reading your state.
                </p>
              </div>
            </div>
            <div className="cr-howto__row">
              <div className="cr-howto__icon is-cloak">FHE</div>
              <div>
                <h3>Hold Space = cloak (privacy)</h3>
                <p>
                  Encrypted hide. Scanners miss you while energy lasts. Blue orbs refill cloak.
                </p>
              </div>
            </div>
          </div>

          <p className="cr-litmus">
            <strong>Season 5 litmus:</strong> if your position were always public, every scanner would hit you. Privacy
            is the dodge — not a skin.
          </p>

          <div className="cr-cta">
            <button type="button" className="cr-btn" onClick={startRun}>
              Start running
            </button>
          </div>
        </section>
      )}

      {stage === "play" && (
        <section className="cr-stage" aria-label="Live run">
          <div className="cr-hud">
            <div className="cr-hud__cell">
              <span>Distance</span>
              <strong>{state.distance}</strong>
            </div>
            <div className="cr-hud__cell">
              <span>Cloak</span>
              <strong>{state.energy}</strong>
            </div>
            <div className="cr-hud__cell">
              <span>Slipped</span>
              <strong>{state.survived}</strong>
            </div>
            <div className="cr-hud__cell">
              <span>Mode</span>
              <strong>{state.cloak ? "FHE" : "OPEN"}</strong>
            </div>
          </div>

          <div className="cr-legend">
            <span>
              <i className="wall" /> Wall → change lane
            </span>
            <span>
              <i className="scan" /> Scanner → need cloak
            </span>
            <span>
              <i className="orb" /> Orb → refill
            </span>
            <span>
              <i className="cloak" /> You cloaked
            </span>
          </div>

          <div className="cr-track" role="img" aria-label="Runner track three lanes">
            <div className="cr-lane" />
            <div className="cr-lane" />
            <div className="cr-lane" />
            <div
              className={`cr-player ${state.cloak ? "is-cloak" : ""}`}
              style={{ top: LANE_TOP[state.lane] }}
            >
              {state.cloak ? "FHE" : "YOU"}
            </div>
            {state.obstacles.map((o) => (
              <div
                key={o.id}
                className={`cr-obs is-${o.kind}`}
                style={{ left: o.x, top: LANE_TOP[o.lane] }}
              >
                {o.kind === "scanner" ? "EYE" : o.kind === "wall" ? "BLK" : "+"}
              </div>
            ))}
          </div>

          <div className="cr-controls">
            <div className="cr-pad">
              <button
                type="button"
                className="cr-btn cr-btn--ghost"
                onClick={() => {
                  matchRef.current.move(-1);
                  sfx.play("move");
                  setTick((t) => t + 1);
                }}
              >
                Up
              </button>
              <button
                type="button"
                className="cr-btn cr-btn--ghost"
                onClick={() => {
                  matchRef.current.move(1);
                  sfx.play("move");
                  setTick((t) => t + 1);
                }}
              >
                Down
              </button>
            </div>
            <button
              type="button"
              className={`cr-btn cr-btn--cloak ${cloakHeld ? "is-on" : ""}`}
              onPointerDown={(e) => {
                e.preventDefault();
                cloakHeldRef.current = true;
                setCloakHeld(true);
                matchRef.current.setCloak(true);
              }}
              onPointerUp={() => {
                cloakHeldRef.current = false;
                setCloakHeld(false);
                matchRef.current.setCloak(false);
              }}
              onPointerLeave={() => {
                cloakHeldRef.current = false;
                setCloakHeld(false);
                matchRef.current.setCloak(false);
              }}
            >
              Hold cloak (Space)
            </button>
            <div className="cr-energy" aria-label="Cloak energy">
              <div className="cr-energy__fill" style={{ width: `${state.energy}%` }} />
            </div>
          </div>
          <p className="cr-tip">
            Walls = move lanes. Red eyes = hold cloak so FHE hides you. Without privacy, scanners always win.
          </p>
        </section>
      )}

      {stage === "over" && (
        <section className="cr-stage cr-over" aria-label="Run over">
          <h2>{state.scanned > 0 ? "Scanner caught you" : "Hit a wall"}</h2>
          <p className="cr-lead" style={{ margin: "0 auto" }}>
            {state.scanned > 0
              ? "You were public when a scanner looked. Cloak next time — that’s the FHE dodge."
              : "Privacy doesn’t stop solid walls. Lane-change is still skill."}
          </p>
          <div className="cr-over__stats">
            <span>
              Distance<em>{state.distance}</em>
            </span>
            <span>
              Slipped<em>{state.survived}</em>
            </span>
            <span>
              Cloak left<em>{state.energy}</em>
            </span>
          </div>
          <p className="cr-litmus">
            <strong>Judge line:</strong> scanners are the transparent chain; cloak is Zama FHE. The run dies without
            confidential state.
          </p>
          <div className="cr-cta" style={{ justifyContent: "center" }}>
            <button type="button" className="cr-btn" onClick={startRun}>
              Run again
            </button>
            <button type="button" className="cr-btn cr-btn--ghost" onClick={() => setStage("intro")}>
              How it works
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
