"use client";

import "./blockfall.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { parseSeedHex, tetris } from "@skill-arena/engine";
import { fetchTodayChallenge, saveFreeRun, verifyFreeRun } from "../../lib/arena-api";
import { clearPanel, drawField, drawPreviewPiece, prepareCanvas, VISIBLE_ROWS } from "../../lib/blockfall-render";
import { loadPlayerName, savePlayerName } from "../../lib/local-scores";
import { formatDay, NAME_PATTERN, utcDay, type ChallengeKind } from "../../lib/scores";
import { submitPaidRun, type PaidTicket } from "../../lib/vault-api";
import { BlockfallIcon, CheckIcon, CloseIcon, CrossIcon, KeycapIcon, PadArrowIcon, PadDropIcon, PadRotateIcon } from "../icons";
import { Lcd } from "../Lcd";
import { MuteButton } from "../MuteButton";
import { PaidResult } from "../paid/PaidResult";
import { useSound } from "../SoundProvider";
import { PadButton } from "../touch/PadButton";

type Game = InstanceType<typeof tetris.TetrisGame>;
type Recorder = InstanceType<typeof tetris.TetrisInputRecorder>;
type Phase = "ready" | "running" | "paused" | "over";

interface Layout {
  cell: number;
  previewCell: number;
  side: number;
}

const WIDE: Layout = { cell: 24, previewCell: 14, side: 84 };
const NARROW: Layout = { cell: 18, previewCell: 11, side: 60 };
const NARROW_QUERY = "(max-width: 480px)";
const STEP_MS = 1000 / tetris.TICKS_PER_SECOND;
const MAX_STEPS_PER_FRAME = 8;

const KEYMAP: Record<string, tetris.Key> = {
  ArrowLeft: tetris.Key.Left,
  ArrowRight: tetris.Key.Right,
  ArrowDown: tetris.Key.SoftDrop,
  Space: tetris.Key.HardDrop,
  ArrowUp: tetris.Key.RotateCw,
  KeyX: tetris.Key.RotateCw,
  KeyZ: tetris.Key.RotateCcw,
  ControlLeft: tetris.Key.RotateCcw,
  KeyC: tetris.Key.Hold,
  ShiftLeft: tetris.Key.Hold,
  ShiftRight: tetris.Key.Hold,
};

interface Hud {
  score: number;
  seconds: number;
  lines: number;
  level: number;
}

interface RunOutcome {
  verdict: "checking" | "verified" | "rejected";
  reason: string | null;
  score: number;
  lines: number;
  pieces: number;
  endReason: tetris.EndReason;
  hash: string;
  events: number;
  log: tetris.TetrisRunLog;
  rank: number | null;
}

function randomSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hudOf(game: Game): Hud {
  return {
    score: game.score,
    seconds: Math.ceil(game.ticksRemaining / tetris.TICKS_PER_SECOND),
    lines: game.lines,
    level: game.level,
  };
}

const END_TITLES: Record<tetris.EndReason, string> = {
  time: "Time's up!",
  "block-out": "Topped out",
  "lock-out": "Topped out",
};

export function BlockfallGame({ paid }: { paid?: PaidTicket }) {
  const { sfx } = useSound();
  const [challenge, setChallenge] = useState<ChallengeKind>("daily");
  const [day, setDay] = useState<string | null>(null);
  const [seed, setSeed] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [phase, setPhaseState] = useState<Phase>("ready");
  const [hud, setHud] = useState<Hud>({ score: 0, seconds: tetris.RUN_TICKS / tetris.TICKS_PER_SECOND, lines: 0, level: 1 });
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [layout, setLayout] = useState<Layout>(WIDE);
  const layoutRef = useRef<Layout>(WIDE);

  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const apply = () => {
      const next = mq.matches ? NARROW : WIDE;
      layoutRef.current = next;
      setLayout(next);
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const gameRef = useRef<Game | null>(null);
  const recorderRef = useRef<Recorder | null>(null);
  const fieldRef = useRef<HTMLCanvasElement>(null);
  const holdRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("ready");
  const runIdRef = useRef(0);
  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const draw = useCallback(() => {
    const game = gameRef.current;
    if (!game || !fieldRef.current || !holdRef.current || !nextRef.current) return;
    const { cell, previewCell, side } = layoutRef.current;
    drawField(prepareCanvas(fieldRef.current, tetris.BOARD_WIDTH * cell, VISIBLE_ROWS * cell), game, cell);

    const slot = previewCell * 3 + 8;
    const holdCtx = prepareCanvas(holdRef.current, side, slot);
    clearPanel(holdCtx, side, slot);
    if (game.held !== null) drawPreviewPiece(holdCtx, game.held, 0, side, slot, previewCell, !game.canHold);

    const nextCtx = prepareCanvas(nextRef.current, side, slot * 5);
    clearPanel(nextCtx, side, slot * 5);
    game.preview.forEach((piece, i) => drawPreviewPiece(nextCtx, piece, i * slot, side, slot, previewCell));
  }, []);

  useEffect(() => {
    requestAnimationFrame(draw);
  }, [layout, draw]);

  const newRun = useCallback(
    (kind: ChallengeKind) => {
      const request = ++runIdRef.current;
      gameRef.current = null;
      recorderRef.current = null;
      setChallenge(kind);
      setSeed(null);
      setDay(null);
      setOutcome(null);
      setBootError(null);
      setPhase("ready");
      void (async () => {
        try {
          const issued = kind === "daily" ? await fetchTodayChallenge() : { day: utcDay(), seed: randomSeed() };
          if (request !== runIdRef.current) return;
          const game = new tetris.TetrisGame(parseSeedHex(issued.seed));
          gameRef.current = game;
          recorderRef.current = new tetris.TetrisInputRecorder();
          setDay(issued.day);
          setSeed(issued.seed);
          setHud(hudOf(game));
          requestAnimationFrame(draw);
        } catch (error) {
          if (request !== runIdRef.current) return;
          setBootError(error instanceof Error ? error.message : "Could not start a run.");
        }
      })();
    },
    [draw, setPhase],
  );

  const paidStartedRef = useRef<string | null>(null);
  useEffect(() => {
    if (paid) {
      if (paidStartedRef.current === paid.ticket) return;
      paidStartedRef.current = paid.ticket;
      const game = new tetris.TetrisGame(parseSeedHex(paid.seed));
      gameRef.current = game;
      recorderRef.current = new tetris.TetrisInputRecorder();
      setSeed(paid.seed);
      setHud(hudOf(game));
      requestAnimationFrame(draw);
      sfx.unlock();
      sfx.play("start");
      setPhase("running");
      return;
    }
    const kind = new URLSearchParams(window.location.search).get("seed") === "random" ? "random" : "daily";
    newRun(kind);
  }, [newRun, paid, draw, sfx, setPhase]);

  const start = useCallback(() => {
    if (!gameRef.current || (phaseRef.current !== "ready" && phaseRef.current !== "paused")) return;
    sfx.unlock();
    if (phaseRef.current === "ready") sfx.play("start");
    setPhase("running");
  }, [sfx, setPhase]);

  const pause = useCallback(() => {
    if (paid || phaseRef.current !== "running") return;
    recorderRef.current?.releaseAll();
    setPhase("paused");
  }, [paid, setPhase]);

  const finish = useCallback(() => {
    const game = gameRef.current;
    const recorder = recorderRef.current;
    if (!game || !recorder || !seed) return;
    const log = recorder.toLog();
    const claim = { score: game.score, hash: game.hash() };
    const runId = runIdRef.current;
    setOutcome({
      verdict: "checking",
      reason: null,
      score: game.score,
      lines: game.lines,
      pieces: game.piecesPlaced,
      endReason: game.over ?? "time",
      hash: claim.hash,
      events: log.events.length,
      log,
      rank: null,
    });
    sfx.play("over");
    setPhase("over");
    if (paid) {
      void submitPaidRun(paid.ticket, log, claim).then((result) => {
        setOutcome((prev) => {
          if (!prev) return prev;
          if (!result.ok) return { ...prev, verdict: "rejected", reason: result.error };
          const v = result.value;
          return v.status === "verified" ? { ...prev, verdict: "verified", reason: null, rank: v.rank } : { ...prev, verdict: "rejected", reason: v.reason };
        });
      });
      return;
    }
    void verifyFreeRun({ game: "blockfall", challenge, seed, log, claim }).then((result) => {
      if (runId !== runIdRef.current) return;
      setOutcome((prev) => {
        if (!prev || prev.hash !== claim.hash) return prev;
        return result.ok ? { ...prev, verdict: "verified", reason: null } : { ...prev, verdict: "rejected", reason: result.error };
      });
    });
  }, [challenge, paid, seed, sfx, setPhase]);

  useEffect(() => {
    if (phase !== "running") return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const frame = (now: number) => {
      const game = gameRef.current;
      const recorder = recorderRef.current;
      if (!game || !recorder) return;
      acc += Math.min(now - last, 250);
      last = now;
      let steps = 0;
      while (acc >= STEP_MS && steps < MAX_STEPS_PER_FRAME && !game.over) {
        game.step(recorder.take(game.tick));
        const cues = game.cues;
        if (cues.linesCleared === 4) sfx.play("quad");
        else if (cues.linesCleared > 0) sfx.play("clear");
        else if (cues.locked) sfx.play("lock");
        else if (cues.held) sfx.play("hold");
        else if (cues.rotated) sfx.play("rotate");
        else if (cues.moved) sfx.play("move");
        acc -= STEP_MS;
        steps++;
      }
      draw();
      const next = hudOf(game);
      setHud((prev) =>
        prev.score === next.score && prev.seconds === next.seconds && prev.lines === next.lines && prev.level === next.level
          ? prev
          : next,
      );
      if (game.over) {
        finish();
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, draw, finish, sfx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const current = phaseRef.current;
      if (e.type === "keydown" && e.code === "Enter" && (current === "ready" || current === "paused")) {
        e.preventDefault();
        start();
        return;
      }
      if (e.type === "keydown" && e.code === "Escape") {
        if (current === "running") pause();
        else if (current === "paused") start();
        return;
      }
      const key = KEYMAP[e.code];
      if (key === undefined || current !== "running") return;
      e.preventDefault();
      if (e.type === "keydown" && e.repeat) return;
      recorderRef.current?.set(key, e.type === "keydown");
    };
    const onBlur = () => pause();
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [start, pause]);

  const press = useCallback((key: tetris.Key, down: boolean) => {
    if (down && phaseRef.current !== "running") return;
    recorderRef.current?.set(key, down);
  }, []);

  const title = paid
    ? "Blockfall: ranked vault run"
    : challenge === "daily" && day
      ? `Blockfall: daily challenge, ${formatDay(day)}`
      : "Blockfall: random seed";

  return (
    <div className="blockfall">
      <section className="win blockfall__window" aria-labelledby="blockfall-title">
        <div className="win__title">
          <BlockfallIcon size={16} />
          <h1 id="blockfall-title">{title}</h1>
          <MuteButton />
          <Link href="/" className="title-btn" aria-label="Close game and return to the lobby" title="Back to lobby">
            <CloseIcon />
          </Link>
        </div>

        <div className="menubar" role="toolbar" aria-label="Game options">
          {!paid && (
            <>
              <button type="button" className="menubar__item" onClick={() => newRun("daily")}>
                New daily run
              </button>
              <button type="button" className="menubar__item" onClick={() => newRun("random")}>
                New random run
              </button>
            </>
          )}
          <button
            type="button"
            className="menubar__item"
            aria-expanded={showControls}
            aria-controls="blockfall-controls"
            onClick={() => setShowControls((v) => !v)}
          >
            Controls
          </button>
        </div>

        <div className="blockfall__body">
          <div className="hud sunken">
            <div className="hud__counter">
              <span className="lcd__label" id="hud-score">
                Score
              </span>
              <Lcd value={hud.score} digits={7} label="Score" />
            </div>
            {paid ? (
              <Link href="/vaults" className="btn hud__start" aria-disabled={phase !== "over"}>
                {phase === "over" ? "Back to vaults" : "Ranked run"}
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn--primary hud__start"
                onClick={phase === "running" ? pause : phase === "over" ? () => newRun(challenge) : start}
              >
                {phase === "running" ? "Pause" : phase === "paused" ? "Resume" : phase === "over" ? "Play again" : "Start"}
              </button>
            )}
            <div className="hud__counter hud__counter--right">
              <span className="lcd__label">Time</span>
              <Lcd value={hud.seconds} digits={3} label="Seconds left" />
            </div>
          </div>

          <div className="playfield">
            <div className="side" style={{ width: layout.side + 2 }}>
              <span className="side__label">Hold</span>
              <canvas ref={holdRef} className="side__canvas sunken" aria-hidden />
              <span className="side__hint keys-only">C or Shift</span>
            </div>

            <div
              className="field-wrap sunken"
              style={{ width: tetris.BOARD_WIDTH * layout.cell + 2, height: VISIBLE_ROWS * layout.cell + 2 }}
            >
              <canvas ref={fieldRef} role="img" aria-label="Blockfall playfield" />
              {phase === "ready" && bootError && (
                <div className="dialog" role="dialog" aria-labelledby="dlg-boot">
                  <div className="win__title">
                    <h2 id="dlg-boot">Can't start</h2>
                  </div>
                  <div className="dialog__body">
                    <p>{bootError}</p>
                    <button type="button" className="btn btn--primary" onClick={() => newRun(challenge)}>
                      Try again
                    </button>
                  </div>
                </div>
              )}
              {phase === "ready" && !bootError && !seed && (
                <div className="dialog" role="dialog" aria-labelledby="dlg-loading">
                  <div className="win__title">
                    <h2 id="dlg-loading">Loading</h2>
                  </div>
                  <div className="dialog__body">
                    <p>Getting the seed from the server…</p>
                  </div>
                </div>
              )}
              {phase === "ready" && !bootError && seed && (
                <div className="dialog" role="dialog" aria-labelledby="dlg-ready">
                  <div className="win__title">
                    <h2 id="dlg-ready">Ready?</h2>
                  </div>
                  <div className="dialog__body">
                    <p>Two minutes on the clock. Everyone playing this seed gets the same pieces.</p>
                    <p className="touch-only">Play with the buttons under the board.</p>
                    <button type="button" className="btn btn--primary btn--big" onClick={start} autoFocus>
                      Start <span className="kbd-hint">(Enter)</span>
                    </button>
                  </div>
                </div>
              )}
              {phase === "paused" && (
                <div className="dialog" role="dialog" aria-labelledby="dlg-paused">
                  <div className="win__title">
                    <h2 id="dlg-paused">Paused</h2>
                  </div>
                  <div className="dialog__body">
                    <p>The clock is stopped. Free play only: tournament runs will not pause.</p>
                    <button type="button" className="btn btn--primary" onClick={start} autoFocus>
                      Resume <span className="kbd-hint">(Esc)</span>
                    </button>
                  </div>
                </div>
              )}
              {phase === "over" && outcome && paid && (
                <PaidResult
                  title={END_TITLES[outcome.endReason]}
                  score={outcome.score}
                  detail={`${outcome.lines} lines · ${outcome.pieces} pieces`}
                  verdict={outcome.verdict}
                  reason={outcome.reason}
                  rank={outcome.rank}
                  hash={outcome.hash}
                />
              )}
              {phase === "over" && outcome && seed && !paid && (
                <ResultDialog outcome={outcome} seed={seed} challenge={challenge} onAgain={() => newRun(challenge)} />
              )}
            </div>

            <div className="side" style={{ width: layout.side + 2 }}>
              <span className="side__label">Next</span>
              <canvas ref={nextRef} className="side__canvas sunken" aria-hidden />
              <dl className="side__stats">
                <div>
                  <dt>Lines</dt>
                  <dd>{hud.lines}</dd>
                </div>
                <div>
                  <dt>Level</dt>
                  <dd>{hud.level}</dd>
                </div>
              </dl>
            </div>
          </div>
          <div className="pad pad--blockfall touch-only" role="group" aria-label="Touch controls">
            <PadButton label="Hold piece" style={{ gridArea: "hold" }} onChange={(down) => press(tetris.Key.Hold, down)}>
              Hold
            </PadButton>
            <PadButton label="Rotate counter-clockwise" style={{ gridArea: "ccw" }} onChange={(down) => press(tetris.Key.RotateCcw, down)}>
              <PadRotateIcon ccw />
            </PadButton>
            <PadButton label="Rotate clockwise" style={{ gridArea: "cw" }} onChange={(down) => press(tetris.Key.RotateCw, down)}>
              <PadRotateIcon />
            </PadButton>
            <PadButton label="Hard drop" className="pad-btn--primary" style={{ gridArea: "drop" }} onChange={(down) => press(tetris.Key.HardDrop, down)}>
              <PadDropIcon />
              Drop
            </PadButton>
            <PadButton label="Move left" style={{ gridArea: "left" }} onChange={(down) => press(tetris.Key.Left, down)}>
              <PadArrowIcon dir="left" />
            </PadButton>
            <PadButton label="Soft drop" style={{ gridArea: "down" }} onChange={(down) => press(tetris.Key.SoftDrop, down)}>
              <PadArrowIcon dir="down" />
            </PadButton>
            <PadButton label="Move right" style={{ gridArea: "right" }} onChange={(down) => press(tetris.Key.Right, down)}>
              <PadArrowIcon dir="right" />
            </PadButton>
          </div>
        </div>

        <div className="win__statusbar">
          <span>Seed {seed ? `${seed.slice(0, 8)}…${seed.slice(-4)}` : "…"}</span>
          <span>Rules {tetris.TETRIS_RULESET_ID}</span>
          <span>Fixed 60 ticks/s</span>
        </div>
      </section>

      {showControls && (
        <section className="win blockfall__controls" id="blockfall-controls" aria-labelledby="controls-title">
          <div className="win__title">
            <KeycapIcon />
            <h2 id="controls-title">Controls</h2>
          </div>
          <div className="win__body">
            <p className="touch-help touch-only">
              Use the buttons under the board. Hold the left or right arrow to slide, hold the down arrow to soft drop, and tap Drop to hard drop.
            </p>
            <table className="controls-table keys-only">
              <tbody>
                <tr>
                  <td>
                    <kbd className="keycap">←</kbd> <kbd className="keycap">→</kbd>
                  </td>
                  <td>Move (hold to slide)</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">↓</kbd>
                  </td>
                  <td>Soft drop, 1 point per row</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">Space</kbd>
                  </td>
                  <td>Hard drop, 2 points per row</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">↑</kbd> <kbd className="keycap">X</kbd>
                  </td>
                  <td>Rotate clockwise</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">Z</kbd> <kbd className="keycap">Ctrl</kbd>
                  </td>
                  <td>Rotate counter-clockwise</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">C</kbd> <kbd className="keycap">Shift</kbd>
                  </td>
                  <td>Hold piece (once per piece)</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">Esc</kbd>
                  </td>
                  <td>Pause (free play only)</td>
                </tr>
              </tbody>
            </table>
            <p className="muted controls-scoring">
              Lines: 100 / 300 / 500 / 800 × level. Back-to-back 4-line clears score ×1.5. Chained clears add a combo bonus.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

function VerdictLine({ outcome }: { outcome: RunOutcome }) {
  switch (outcome.verdict) {
    case "checking":
      return (
        <p className="verdict" data-testid="replay-verdict">
          Checking the replay on the server…
        </p>
      );
    case "verified":
      return (
        <p className="verdict verdict--ok" data-testid="replay-verdict">
          <CheckIcon />
          Replay verified (state {outcome.hash})
        </p>
      );
    case "rejected":
      return (
        <p className="verdict verdict--bad" data-testid="replay-verdict">
          <CrossIcon />
          Replay check failed: {outcome.reason ?? "unknown"}
        </p>
      );
    default: {
      const exhaustive: never = outcome.verdict;
      throw new Error(`unknown verdict ${String(exhaustive)}`);
    }
  }
}

interface ResultDialogProps {
  outcome: RunOutcome;
  seed: string;
  challenge: ChallengeKind;
  onAgain: () => void;
}

function ResultDialog({ outcome, seed, challenge, onAgain }: ResultDialogProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedRank, setSavedRank] = useState<number | null>(null);

  useEffect(() => setName(loadPlayerName()), []);

  const onSave = (e: FormEvent) => {
    e.preventDefault();
    if (saving || outcome.verdict !== "verified") return;
    const trimmed = name.trim();
    if (!NAME_PATTERN.test(trimmed)) {
      setError("Use 2 to 16 letters, numbers, spaces, dots, dashes or underscores.");
      return;
    }
    savePlayerName(trimmed);
    setSaving(true);
    setError(null);
    void saveFreeRun({
      game: "blockfall",
      name: trimmed,
      challenge,
      seed,
      log: outcome.log,
      claim: { score: outcome.score, hash: outcome.hash },
    }).then((result) => {
      setSaving(false);
      if (result.ok) setSavedRank(result.value.rank);
      else setError(result.error);
    });
  };

  return (
    <div className="dialog dialog--result" role="dialog" aria-labelledby="dlg-result">
      <div className="win__title">
        <h2 id="dlg-result">{END_TITLES[outcome.endReason]}</h2>
      </div>
      <div className="dialog__body">
        <p className="result__score pixel" aria-label={`Score ${outcome.score}`}>
          {outcome.score.toLocaleString()}
        </p>
        <p className="muted">
          {outcome.lines} lines · {outcome.pieces} pieces · {outcome.events} inputs
        </p>
        <VerdictLine outcome={outcome} />

        {savedRank ? (
          <p>
            Saved. You are <strong>#{savedRank}</strong> on {challenge === "daily" ? "today's" : "the random-seed"} board.{" "}
            <Link href="/leaderboard">View leaderboard</Link>
          </p>
        ) : outcome.verdict === "verified" ? (
          <form className="result__form" onSubmit={onSave} noValidate>
            <label className="field" htmlFor="player-name">
              Name for the leaderboard
              <input
                id="player-name"
                className="input"
                value={name}
                maxLength={16}
                autoComplete="nickname"
                onChange={(e) => setName(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "name-error" : undefined}
                autoFocus
              />
            </label>
            {error && (
              <p id="name-error" className="field-error">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? "Saving…" : "Save score"}
            </button>
          </form>
        ) : null}
        <button type="button" className="btn" onClick={onAgain}>
          Play again
        </button>
      </div>
    </div>
  );
}
