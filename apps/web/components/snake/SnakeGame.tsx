"use client";

import "./snake.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { parseSeedHex, snake } from "@skill-arena/engine";
import { fetchTodayChallenge, saveFreeRun, verifyFreeRun } from "../../lib/arena-api";
import { prepareCanvas } from "../../lib/blockfall-render";
import { loadPlayerName, savePlayerName } from "../../lib/local-scores";
import { formatDay, NAME_PATTERN, utcDay, type ChallengeKind } from "../../lib/scores";
import { drawSnake, SNAKE_CELL } from "../../lib/snake-render";
import { submitPaidRun, type PaidTicket } from "../../lib/vault-api";
import { CheckIcon, CloseIcon, CrossIcon, KeycapIcon, PadArrowIcon, SnakeIcon, type PadDirection } from "../icons";
import { Lcd } from "../Lcd";
import { MuteButton } from "../MuteButton";
import { PaidResult } from "../paid/PaidResult";
import { useSound } from "../SoundProvider";
import { PadButton } from "../touch/PadButton";

type Game = InstanceType<typeof snake.SnakeGame>;
type Recorder = InstanceType<typeof snake.SnakeInputRecorder>;
type Phase = "ready" | "running" | "paused" | "over";

const STEP_MS = 1000 / snake.TICKS_PER_SECOND;
const MAX_STEPS_PER_FRAME = 8;
const RUN_MINUTES = snake.MAX_TICKS / snake.TICKS_PER_SECOND / 60;

const KEYMAP: Record<string, snake.Dir> = {
  ArrowUp: snake.Dir.Up,
  ArrowRight: snake.Dir.Right,
  ArrowDown: snake.Dir.Down,
  ArrowLeft: snake.Dir.Left,
  KeyW: snake.Dir.Up,
  KeyD: snake.Dir.Right,
  KeyS: snake.Dir.Down,
  KeyA: snake.Dir.Left,
};

/** Finger travel in CSS pixels that counts as one swipe. */
const SWIPE_PX = 24;

const PAD: readonly { dir: snake.Dir; icon: PadDirection; label: string }[] = [
  { dir: snake.Dir.Up, icon: "up", label: "Turn up" },
  { dir: snake.Dir.Left, icon: "left", label: "Turn left" },
  { dir: snake.Dir.Down, icon: "down", label: "Turn down" },
  { dir: snake.Dir.Right, icon: "right", label: "Turn right" },
];

interface Swipe {
  id: number;
  x: number;
  y: number;
  last: snake.Dir | null;
}

interface RunOutcome {
  verdict: "checking" | "verified" | "rejected";
  reason: string | null;
  score: number;
  length: number;
  apples: number;
  end: snake.EndReason;
  hash: string;
  log: snake.SnakeRunLog;
  rank: number | null;
}

function randomSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function endTitle(end: snake.EndReason): string {
  switch (end) {
    case "crash":
      return "Ouch! You hit yourself";
    case "time":
      return "Time's up!";
    case "full":
      return "Board cleared!";
    default: {
      const exhaustive: never = end;
      throw new Error(`unknown end ${String(exhaustive)}`);
    }
  }
}

function detailLine(outcome: RunOutcome): string {
  return `${outcome.apples} apple${outcome.apples === 1 ? "" : "s"} · length ${outcome.length}`;
}

export function SnakeGame({ paid }: { paid?: PaidTicket }) {
  const { sfx } = useSound();
  const [challenge, setChallenge] = useState<ChallengeKind>("daily");
  const [day, setDay] = useState<string | null>(null);
  const [seed, setSeed] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [phase, setPhaseState] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [length, setLength] = useState(snake.START_LENGTH);
  const [level, setLevel] = useState(1);
  const [seconds, setSeconds] = useState(snake.MAX_TICKS / snake.TICKS_PER_SECOND);
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [showControls, setShowControls] = useState(true);

  const gameRef = useRef<Game | null>(null);
  const recorderRef = useRef<Recorder | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("ready");
  const runIdRef = useRef(0);
  const progressRef = useRef({ apples: 0, level: 1 });

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const draw = useCallback(() => {
    const game = gameRef.current;
    const canvas = canvasRef.current;
    if (!game || !canvas) return;
    drawSnake(prepareCanvas(canvas, snake.COLS * SNAKE_CELL, snake.ROWS * SNAKE_CELL), game);
  }, []);

  const resetHud = useCallback(() => {
    progressRef.current = { apples: 0, level: 1 };
    setScore(0);
    setLength(snake.START_LENGTH);
    setLevel(1);
    setSeconds(snake.MAX_TICKS / snake.TICKS_PER_SECOND);
  }, []);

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
      resetHud();
      setPhase("ready");
      void (async () => {
        try {
          const issued = kind === "daily" ? await fetchTodayChallenge("snake") : { day: utcDay(), seed: randomSeed() };
          if (request !== runIdRef.current) return;
          gameRef.current = new snake.SnakeGame(parseSeedHex(issued.seed));
          recorderRef.current = new snake.SnakeInputRecorder();
          setDay(issued.day);
          setSeed(issued.seed);
          requestAnimationFrame(draw);
        } catch (error) {
          if (request !== runIdRef.current) return;
          setBootError(error instanceof Error ? error.message : "Could not start a run.");
        }
      })();
    },
    [draw, resetHud, setPhase],
  );

  const paidStartedRef = useRef<string | null>(null);
  useEffect(() => {
    if (paid) {
      if (paidStartedRef.current === paid.ticket) return;
      paidStartedRef.current = paid.ticket;
      gameRef.current = new snake.SnakeGame(parseSeedHex(paid.seed));
      recorderRef.current = new snake.SnakeInputRecorder();
      setSeed(paid.seed);
      resetHud();
      requestAnimationFrame(draw);
      sfx.unlock();
      sfx.play("start");
      setPhase("running");
      return;
    }
    const kind = new URLSearchParams(window.location.search).get("seed") === "random" ? "random" : "daily";
    newRun(kind);
  }, [newRun, paid, draw, resetHud, sfx, setPhase]);

  const start = useCallback(() => {
    if (!gameRef.current || (phaseRef.current !== "ready" && phaseRef.current !== "paused")) return;
    sfx.unlock();
    if (phaseRef.current === "ready") sfx.play("start");
    setPhase("running");
  }, [sfx, setPhase]);

  const pause = useCallback(() => {
    if (paid || phaseRef.current !== "running") return;
    setPhase("paused");
  }, [paid, setPhase]);

  const finish = useCallback(() => {
    const game = gameRef.current;
    const recorder = recorderRef.current;
    if (!game || !recorder || !seed) return;
    const log = recorder.toLog();
    const claim = { score: game.score, hash: game.hash() };
    const runId = runIdRef.current;
    const end = game.over ?? "time";
    setOutcome({ verdict: "checking", reason: null, score: game.score, length: game.length, apples: game.apples, end, hash: claim.hash, log, rank: null });
    sfx.play(end === "full" ? "quad" : "over");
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
    void verifyFreeRun({ game: "snake", challenge, seed, log, claim }).then((result) => {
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
        if (game.apples > progressRef.current.apples) sfx.play(game.level > progressRef.current.level ? "quad" : "clear");
        progressRef.current = { apples: game.apples, level: game.level };
        acc -= STEP_MS;
        steps++;
      }
      draw();
      setScore(game.score);
      setLength(game.length);
      setLevel(game.level);
      setSeconds(Math.ceil(game.ticksRemaining / snake.TICKS_PER_SECOND));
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
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const current = phaseRef.current;
      if (event.code === "Enter" && (current === "ready" || current === "paused")) {
        event.preventDefault();
        start();
        return;
      }
      if (event.code === "Escape" || event.code === "KeyP") {
        if (current === "running") pause();
        else if (current === "paused") start();
        return;
      }
      const dir = KEYMAP[event.code];
      if (dir === undefined || current !== "running") return;
      event.preventDefault();
      if (event.repeat) return;
      recorderRef.current?.press(dir);
    };
    const onBlur = () => pause();
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [start, pause]);

  const turn = useCallback((dir: snake.Dir) => {
    if (phaseRef.current === "running") recorderRef.current?.press(dir);
  }, []);

  const swipeRef = useRef<Swipe | null>(null);
  const onSwipeStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || phaseRef.current !== "running") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    swipeRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, last: null };
  };
  const onSwipeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (Math.abs(dx) < SWIPE_PX && Math.abs(dy) < SWIPE_PX) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? snake.Dir.Right : snake.Dir.Left) : dy > 0 ? snake.Dir.Down : snake.Dir.Up;
    swipe.x = event.clientX;
    swipe.y = event.clientY;
    if (dir === swipe.last) return;
    swipe.last = dir;
    turn(dir);
  };
  const onSwipeEnd = () => {
    swipeRef.current = null;
  };

  const title = paid
    ? "Snake: ranked vault run"
    : challenge === "random"
      ? "Snake: random seed"
      : day
        ? `Snake: daily challenge, ${formatDay(day)}`
        : "Snake";

  return (
    <div className="play">
      <section className="win play__window" aria-labelledby="snake-title">
        <div className="win__title">
          <SnakeIcon size={16} />
          <h1 id="snake-title">{title}</h1>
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
          <button type="button" className="menubar__item" aria-expanded={showControls} aria-controls="snake-controls" onClick={() => setShowControls((v) => !v)}>
            Controls
          </button>
        </div>
        <div className="play__body">
          <div className="hud sunken">
            <div className="hud__counter">
              <span className="lcd__label">Score</span>
              <Lcd value={score} digits={5} label="Score" />
            </div>
            {paid ? (
              <Link href="/vaults" className="btn hud__start" aria-disabled={phase !== "over"}>
                {phase === "over" ? "Back to vaults" : "Ranked run"}
              </Link>
            ) : (
              <button type="button" className="btn btn--primary hud__start" onClick={phase === "running" ? pause : phase === "over" ? () => newRun(challenge) : start}>
                {phase === "running" ? "Pause" : phase === "paused" ? "Resume" : phase === "over" ? "Play again" : "Start"}
              </button>
            )}
            <div className="hud__counter hud__counter--right">
              <span className="lcd__label">Time</span>
              <Lcd value={seconds} digits={3} label="Seconds left" />
            </div>
          </div>
          <div
            className={`stage stage--fit${phase === "running" ? " touch-surface" : ""}`}
            onPointerDown={onSwipeStart}
            onPointerMove={onSwipeMove}
            onPointerUp={onSwipeEnd}
            onPointerCancel={onSwipeEnd}
          >
            <canvas ref={canvasRef} className="sunken canvas-fit" aria-hidden />
            {phase === "ready" && bootError && (
              <div className="dialog" role="dialog" aria-labelledby="snake-boot">
                <div className="win__title">
                  <h2 id="snake-boot">Can&apos;t start</h2>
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
              <div className="dialog" role="dialog" aria-labelledby="snake-loading">
                <div className="win__title">
                  <h2 id="snake-loading">Loading</h2>
                </div>
                <div className="dialog__body">
                  <p>Getting the seed from the server…</p>
                </div>
              </div>
            )}
            {phase === "ready" && !bootError && seed && (
              <div className="dialog" role="dialog" aria-labelledby="snake-ready">
                <div className="win__title">
                  <h2 id="snake-ready">Ready?</h2>
                </div>
                <div className="dialog__body">
                  <p>Eat apples to grow longer. The edges wrap around, so the only way to lose is to run into yourself.</p>
                  <p className="touch-only">Swipe on the board or use the arrow pad to turn.</p>
                  <button type="button" className="btn btn--primary btn--big" onClick={start} autoFocus>
                    Start <span className="kbd-hint">(Enter)</span>
                  </button>
                </div>
              </div>
            )}
            {phase === "paused" && (
              <div className="dialog" role="dialog" aria-labelledby="snake-paused">
                <div className="win__title">
                  <h2 id="snake-paused">Paused</h2>
                </div>
                <div className="dialog__body">
                  <p>The snake is waiting. Free play only: ranked vault runs do not pause.</p>
                  <button type="button" className="btn btn--primary" onClick={start} autoFocus>
                    Resume <span className="kbd-hint">(Esc)</span>
                  </button>
                </div>
              </div>
            )}
            {phase === "over" && outcome && paid && (
              <PaidResult
                title={endTitle(outcome.end)}
                score={outcome.score}
                detail={detailLine(outcome)}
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
          <p className="snake__meta">
            <span>Length {length}</span>
            <span>
              Speed {level}/{snake.MAX_LEVEL}
            </span>
          </p>
          <div className="pad pad--arrows touch-only" role="group" aria-label="Arrow pad">
            {PAD.map(({ dir, icon, label }) => (
              <PadButton key={icon} label={label} style={{ gridArea: icon }} onChange={(down) => down && turn(dir)}>
                <PadArrowIcon dir={icon} />
              </PadButton>
            ))}
          </div>
        </div>
        <div className="win__statusbar">
          <span>Seed {seed ? `${seed.slice(0, 8)}…${seed.slice(-4)}` : "…"}</span>
          <span>Rules {snake.SNAKE_RULESET_ID}</span>
          <span>Fixed 60 ticks/s</span>
        </div>
      </section>
      {showControls && (
        <section className="win play__controls" id="snake-controls" aria-labelledby="snake-controls-title">
          <div className="win__title">
            <KeycapIcon />
            <h2 id="snake-controls-title">Controls</h2>
          </div>
          <div className="win__body">
            <p className="touch-help touch-only">Swipe on the board to turn, or tap the arrow pad under it.</p>
            <table className="controls-table keys-only">
              <tbody>
                <tr>
                  <td>
                    <kbd className="keycap">←</kbd> <kbd className="keycap">↑</kbd> <kbd className="keycap">→</kbd> <kbd className="keycap">↓</kbd>
                  </td>
                  <td>Turn</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">W</kbd> <kbd className="keycap">A</kbd> <kbd className="keycap">S</kbd> <kbd className="keycap">D</kbd>
                  </td>
                  <td>Turn</td>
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
              Each apple is worth 10 points times your speed. Every {snake.APPLES_PER_LEVEL} apples the snake speeds up, to a top speed of{" "}
              {snake.MAX_LEVEL}. A run lasts up to {RUN_MINUTES} minutes.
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

function ResultDialog({ outcome, seed, challenge, onAgain }: { outcome: RunOutcome; seed: string; challenge: ChallengeKind; onAgain: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedRank, setSavedRank] = useState<number | null>(null);
  useEffect(() => setName(loadPlayerName()), []);

  const onSave = (event: FormEvent) => {
    event.preventDefault();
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
      game: "snake",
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
    <div className="dialog dialog--result" role="dialog" aria-labelledby="snake-result">
      <div className="win__title">
        <h2 id="snake-result">{endTitle(outcome.end)}</h2>
      </div>
      <div className="dialog__body">
        <p className="result__score pixel" aria-label={`Score ${outcome.score}`}>
          {outcome.score.toLocaleString()}
        </p>
        <p className="muted">{detailLine(outcome)}</p>
        <VerdictLine outcome={outcome} />
        {savedRank ? (
          <p>
            Saved. You are <strong>#{savedRank}</strong> on {challenge === "daily" ? "today's" : "the random-seed"} board.{" "}
            <Link href="/leaderboard?game=snake">View leaderboard</Link>
          </p>
        ) : outcome.verdict === "verified" ? (
          <form className="result__form" onSubmit={onSave} noValidate>
            <label className="field" htmlFor="snake-name">
              Name for the leaderboard
              <input id="snake-name" className="input" value={name} maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
            {error && <p className="field-error">{error}</p>}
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
