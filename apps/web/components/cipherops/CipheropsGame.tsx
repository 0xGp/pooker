"use client";

import "./cipherops.css";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cipherops } from "@skill-arena/engine";

const MISSION_DATA = {
  codename: "OPERATION: GHOST PROTOCOL",
  cipherType: "CAESAR SHIFT",
  /** Plaintext encrypted with +3 */
  encryptedText: "WKH VBQGLFDWH LV DW WKH GRFNV",
  targetText: "THE SYNDICATE IS AT THE DOCKS",
  hint: "Undo the shift by 3 — align the alphabet matrix until the stream reads clear.",
} as const;

const COLOR_LABELS = ["", "Signal A", "Signal B", "Signal C", "Signal D", "Signal E", "Signal F"];
const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

type DoorStatus = "ACTIVE" | "SUCCESS" | "FAILED";

function caesarDecode(text: string, shiftAmount: number): string {
  return text.replace(/[A-Z]/g, (char) => {
    const code = char.charCodeAt(0) - 65;
    const shifted = (code - shiftAmount + 26) % 26;
    return String.fromCharCode(shifted + 65);
  });
}

function Peg({ c }: { c: number }) {
  return <span className="ops-peg" data-c={c} aria-hidden />;
}

function HintDots({ black, white }: { black: number; white: number }) {
  const dots: Array<"black" | "white" | "empty"> = [];
  for (let i = 0; i < black; i++) dots.push("black");
  for (let i = 0; i < white; i++) dots.push("white");
  while (dots.length < cipherops.CODE_LEN) dots.push("empty");
  return (
    <div className="ops-hints" aria-label={`${black} exact, ${white} present`}>
      {dots.map((d, i) => (
        <span key={i} className={`ops-hint ${d === "black" ? "is-black" : ""} ${d === "white" ? "is-white" : ""}`} />
      ))}
    </div>
  );
}

export function CipheropsGame() {
  const [shift, setShift] = useState(0);
  const [timeLeft, setTimeLeft] = useState(75);
  const [trace, setTrace] = useState(0);
  const [doorStatus, setDoorStatus] = useState<DoorStatus>("ACTIVE");

  const [mission, setMission] = useState(() => cipherops.CipheropsMission.start());
  const [tick, setTick] = useState(0);
  const [draft, setDraft] = useState<number[]>([0, 0, 0, 0]);
  const [active, setActive] = useState(0);
  const [log, setLog] = useState("Confidential vault locked until the door stream authenticates.");

  const fileOpen = doorStatus === "SUCCESS";
  const decodedPreview = useMemo(() => caesarDecode(MISSION_DATA.encryptedText, shift), [shift]);

  const state = useMemo(() => {
    void tick;
    return mission.state;
  }, [mission, tick]);

  useEffect(() => {
    if (doorStatus !== "ACTIVE") return;
    if (timeLeft <= 0) {
      setDoorStatus("FAILED");
      return;
    }
    const timer = window.setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearInterval(timer);
  }, [timeLeft, doorStatus]);

  const resetDoor = () => {
    setShift(0);
    setTimeLeft(75);
    setTrace(0);
    setDoorStatus("ACTIVE");
    setMission(cipherops.CipheropsMission.start());
    setDraft([0, 0, 0, 0]);
    setActive(0);
    setTick(0);
    setLog("Terminal rebooted. Re-authenticate the intercepted stream.");
  };

  const handleVerify = () => {
    if (doorStatus !== "ACTIVE") return;
    if (decodedPreview === MISSION_DATA.targetText) {
      setDoorStatus("SUCCESS");
      mission.acceptBriefing();
      setTick((t) => t + 1);
      setLog("Door open. Confidential Mastermind file mounted — crack the sealed vault code.");
      return;
    }
    const next = Math.min(100, trace + 34);
    setTrace(next);
    if (next >= 100) setDoorStatus("FAILED");
  };

  const paint = (color: number) => {
    if (state.phase !== "infiltrate") return;
    setDraft((prev) => {
      const next = [...prev];
      next[active] = color;
      return next;
    });
    setActive((a) => Math.min(a + 1, cipherops.CODE_LEN - 1));
  };

  const transmit = () => {
    if (state.phase !== "infiltrate") return;
    if (draft.some((d) => d === 0)) {
      setLog("Fill all four signal slots before transmit.");
      return;
    }
    try {
      const row = mission.submitGuess(draft);
      setTick((t) => t + 1);
      setDraft([0, 0, 0, 0]);
      setActive(0);
      if (mission.state.phase === "cleared") {
        setLog("Vault code cracked. Power clearance CLASSIFIED — duel layer next.");
      } else if (mission.state.phase === "failed") {
        setLog("Vault burned. No power. Reboot terminal to retry the full mission.");
      } else {
        setLog(`Intel: ${row.hint.black} exact · ${row.hint.white} present · ${mission.state.guessesLeft} attempts left.`);
      }
    } catch (err) {
      setLog(err instanceof Error ? err.message : "Transmit failed.");
    }
  };

  const emptyRows = Math.max(0, cipherops.MAX_GUESSES - state.rows.length);

  return (
    <div className="hud">
      <div className="hud-frame">
        <header className="hud-header">
          <div className="hud-badge">IMF TERMINAL // {MISSION_DATA.codename}</div>
          <div className="hud-metrics">
            <span className={doorStatus === "ACTIVE" && timeLeft <= 15 ? "danger" : ""}>
              TIME: 00:{String(Math.max(0, timeLeft)).padStart(2, "0")}
            </span>
            <span className={trace >= 60 ? "danger" : ""}>TRACE: {Math.min(trace, 100)}%</span>
            <span>DOOR: {doorStatus}</span>
          </div>
        </header>

        <div className="hud-nav">
          <span>CIPHEROPS // open confidential file → sealed Mastermind vault</span>
          <Link href="/">← Seedrush lobby</Link>
        </div>

        <main className="hud-grid">
          <section className="panel" aria-labelledby="stream-h">
            <h3 id="stream-h">01 // INTERCEPTED STREAM</h3>
            <div className="terminal-box encrypted">{MISSION_DATA.encryptedText}</div>
            <p className="intel-note">PROTOCOL: {MISSION_DATA.cipherType}</p>
            <p className="intel-note">INTEL: {MISSION_DATA.hint}</p>
            <p className="intel-note">STORY: Authenticate decryption to open the confidential vault file.</p>
            <div className="trace-bar" aria-hidden>
              <span style={{ width: `${Math.min(trace, 100)}%` }} />
            </div>
          </section>

          <section className="panel center-panel" aria-labelledby="align-h">
            <h3 id="align-h">02 // FREQUENCY ALIGNMENT</h3>
            <div className="dial-controls">
              <button
                type="button"
                onClick={() => setShift((s) => (s - 1 + 26) % 26)}
                disabled={doorStatus !== "ACTIVE"}
              >
                − SHIFT
              </button>
              <div className="shift-readout">OFFSET: {shift}</div>
              <button type="button" onClick={() => setShift((s) => (s + 1) % 26)} disabled={doorStatus !== "ACTIVE"}>
                + SHIFT
              </button>
            </div>

            <div className="terminal-box preview">{decodedPreview}</div>

            {doorStatus === "ACTIVE" ? (
              <button type="button" className="action-btn" onClick={handleVerify}>
                AUTHENTICATE DECRYPTION
              </button>
            ) : (
              <div className={`status-banner ${doorStatus.toLowerCase()}`}>
                {doorStatus === "SUCCESS"
                  ? "ACCESS GRANTED // CONFIDENTIAL FILE UNLOCKED"
                  : "SIGNAL COMPROMISED // TRACE COMPLETE"}
                {doorStatus === "SUCCESS" ? (
                  <p className="door-success-note">Scroll the vault file below — Mastermind is live.</p>
                ) : (
                  <button type="button" className="reset-btn" onClick={resetDoor}>
                    REBOOT TERMINAL
                  </button>
                )}
                {doorStatus === "SUCCESS" && (
                  <button type="button" className="reset-btn" onClick={resetDoor}>
                    REBOOT MISSION
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="matrix-h">
            <h3 id="matrix-h">03 // CIPHER MATRIX</h3>
            <div className="matrix-grid" aria-label="Alphabet mapping">
              {ALPHA.split("").map((letter) => (
                <div key={letter} className="matrix-cell">
                  <span>{letter}</span>
                  <span className="arrow">→</span>
                  <span className="mapped">{caesarDecode(letter, shift)}</span>
                </div>
              ))}
            </div>
          </section>
        </main>

        {fileOpen && (
          <section className="file-stage" aria-labelledby="file-h">
            <span className="file-stamp">CONFIDENTIAL // VAULT CODE</span>
            <h2 id="file-h" className="file-title">
              {state.phase === "cleared"
                ? "EXTRACT — CODE CLEARED"
                : state.phase === "failed"
                  ? "VAULT BURNED"
                  : "INFILTRATE — ENCRYPTED MASTERMIND"}
            </h2>
            <p className="intel-note">
              Four sealed signals. Black = exact place. White = right signal, wrong place. Unused attempts → CLASSIFIED
              Power for Secret Duels (FHE path on Sepolia).
            </p>

            <div className="ops-meta">
              <div>
                <strong>{state.guessesLeft}</strong>
                <span>Attempts left</span>
              </div>
              <div>
                <strong>{state.phase === "cleared" ? "••••" : "SEALED"}</strong>
                <span>Power</span>
              </div>
              <div>
                <strong>{cipherops.CIPHEROPS_RULESET_ID}</strong>
                <span>Rules</span>
              </div>
            </div>

            <div className="ops-sealed__vault" aria-label="Sealed target">
              <span />
              <span />
              <span />
              <span />
            </div>

            <div className="ops-board" role="list">
              {state.rows.map((row, i) => (
                <div key={i} className="ops-row" role="listitem">
                  <span className="ops-row__n">{String(i + 1).padStart(2, "0")}</span>
                  {row.guess.map((c, j) => (
                    <Peg key={j} c={c} />
                  ))}
                  <span />
                  <HintDots black={row.hint.black} white={row.hint.white} />
                </div>
              ))}
              {state.phase === "infiltrate" &&
                Array.from({ length: emptyRows }, (_, i) => (
                  <div key={`e-${i}`} className="ops-row" aria-hidden>
                    <span className="ops-row__n">{String(state.rows.length + i + 1).padStart(2, "0")}</span>
                    {[0, 0, 0, 0].map((_, j) => (
                      <Peg key={j} c={0} />
                    ))}
                    <span />
                    <HintDots black={0} white={0} />
                  </div>
                ))}
            </div>

            {state.phase === "infiltrate" && (
              <div className="ops-compose">
                <p className="intel-note">Compose signal — select slot, then color</p>
                <div className="ops-compose__row">
                  {draft.map((c, i) => (
                    <button
                      key={i}
                      type="button"
                      className={`ops-slot ${active === i ? "is-active" : ""}`}
                      aria-label={`Slot ${i + 1}${c ? `, ${COLOR_LABELS[c]}` : ", empty"}`}
                      onClick={() => setActive(i)}
                    >
                      {c > 0 ? <Peg c={c} /> : null}
                    </button>
                  ))}
                </div>
                <div className="ops-compose__row ops-palette" role="group" aria-label="Signal colors">
                  {[1, 2, 3, 4, 5, 6].map((c) => (
                    <button key={c} type="button" className="ops-peg" data-c={c} aria-label={COLOR_LABELS[c]} onClick={() => paint(c)} />
                  ))}
                </div>
                <div className="ops-actions">
                  <button type="button" className="action-btn" style={{ width: "auto" }} onClick={transmit}>
                    TRANSMIT GUESS
                  </button>
                  <button type="button" onClick={() => setDraft([0, 0, 0, 0])}>
                    CLEAR
                  </button>
                </div>
              </div>
            )}

            {state.phase === "cleared" && (
              <>
                <div className="ops-power">POWER CLEARANCE · CLASSIFIED · DUEL READY</div>
                <div className="ops-actions">
                  <button type="button" onClick={resetDoor}>
                    NEXT DOSSIER
                  </button>
                </div>
              </>
            )}

            {state.phase === "failed" && (
              <div className="ops-actions">
                <button type="button" onClick={resetDoor}>
                  REBOOT MISSION
                </button>
              </div>
            )}

            <p className="ops-log" role="status">
              {log}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
