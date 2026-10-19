"use client";

import "./paddle.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { parseSeedHex, pong } from "@skill-arena/engine";
import { fetchTodayChallenge, saveFreeRun, verifyFreeRun } from "../../lib/arena-api";
import { loadPlayerName, savePlayerName } from "../../lib/local-scores";
import { drawPaddle, PADDLE_SCALE } from "../../lib/paddle-render";
import { prepareCanvas } from "../../lib/blockfall-render";
import { formatDay, NAME_PATTERN, utcDay, type ChallengeKind } from "../../lib/scores";
import { submitPaidRun, type PaidTicket } from "../../lib/vault-api";
import { CheckIcon, CloseIcon, CrossIcon, KeycapIcon, PaddleIcon } from "../icons";
import { Lcd } from "../Lcd";
import { MuteButton } from "../MuteButton";
import { PaidResult } from "../paid/PaidResult";
import { useSound } from "../SoundProvider";

type Game = InstanceType<typeof pong.PongGame>;
type Recorder = InstanceType<typeof pong.PaddleInputRecorder>;
type Phase = "ready" | "running" | "paused" | "over";

const STEP_MS = 1000 / pong.TICKS_PER_SECOND;
const MAX_STEPS_PER_FRAME = 8;

const KEYMAP: Record<string, pong.Key> = {
  ArrowUp: pong.Key.Up,
  ArrowDown: pong.Key.Down,
  KeyW: pong.Key.Up,
  KeyS: pong.Key.Down,
};

/**
 * Touch steering holds Up or Down until the paddle reaches the finger. It only starts moving
 * once the finger is this far away, so a resting finger does not flood the log with key flips.
 */
const STEER_START = 6 * pong.SUB;

interface RunOutcome {
  verdict: "checking" | "verified" | "rejected";
  reason: string | null;
  score: number;
  cpu: number;
  rally: number;
  hash: string;
  log: pong.PaddleRunLog;
  rank: number | null;
}

function randomSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function PaddleGame({ paid }: { paid?: PaidTicket }) {
  const { sfx } = useSound();
  const [challenge, setChallenge] = useState<ChallengeKind>("daily");
  const [day, setDay] = useState<string | null>(null);
  const [seed, setSeed] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [phase, setPhaseState] = useState<Phase>("ready");
  const [you, setYou] = useState(0);
  const [cpu, setCpu] = useState(0);
  const [seconds, setSeconds] = useState(pong.RUN_TICKS / pong.TICKS_PER_SECOND);
  const [rally, setRally] = useState(0);
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [showControls, setShowControls] = useState(true);

  const gameRef = useRef<Game | null>(null);
  const recorderRef = useRef<Recorder | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("ready");
  const runIdRef = useRef(0);
  const pointsRef = useRef({ you: 0, cpu: 0 });
  const touchRef = useRef<{ id: number; target: number } | null>(null);
  const steerRef = useRef(0);

  const steer = useCallback((game: Game, recorder: Recorder) => {
    const touch = touchRef.current;
    if (!touch) return;
    const diff = touch.target - (game.playerY + (pong.PADDLE_H >> 1));
    let dir = steerRef.current;
    if (dir === 0) {
      if (diff > STEER_START) dir = 1;
      else if (diff < -STEER_START) dir = -1;
    } else if (dir * diff <= pong.PLAYER_SPEED) {
      dir = 0;
    }
    if (dir === steerRef.current) return;
    steerRef.current = dir;
    recorder.set(pong.Key.Up, dir === -1);
    recorder.set(pong.Key.Down, dir === 1);
  }, []);

  const releaseSteer = useCallback(() => {
    touchRef.current = null;
    if (steerRef.current === 0) return;
    steerRef.current = 0;
    recorderRef.current?.set(pong.Key.Up, false);
    recorderRef.current?.set(pong.Key.Down, false);
  }, []);

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const draw = useCallback(() => {
    const game = gameRef.current;
    const canvas = canvasRef.current;
    if (!game || !canvas) return;
    drawPaddle(prepareCanvas(canvas, pong.FIELD_PX_W * PADDLE_SCALE, pong.FIELD_PX_H * PADDLE_SCALE), game);
  }, []);

  const newRun = useCallback(
    (kind: ChallengeKind) => {
      const request = ++runIdRef.current;
      gameRef.current = null;
      recorderRef.current = null;
      pointsRef.current = { you: 0, cpu: 0 };
      setChallenge(kind);
      setSeed(null);
      setDay(null);
      setOutcome(null);
      setBootError(null);
      setYou(0);
      setCpu(0);
      setRally(0);
      setSeconds(pong.RUN_TICKS / pong.TICKS_PER_SECOND);
      setPhase("ready");
      void (async () => {
        try {
          const issued = kind === "daily" ? await fetchTodayChallenge("paddle") : { day: utcDay(), seed: randomSeed() };
          if (request !== runIdRef.current) return;
          const game = new pong.PongGame(parseSeedHex(issued.seed));
          gameRef.current = game;
          recorderRef.current = new pong.PaddleInputRecorder();
          setDay(issued.day);
          setSeed(issued.seed);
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
      gameRef.current = new pong.PongGame(parseSeedHex(paid.seed));
      recorderRef.current = new pong.PaddleInputRecorder();
      setSeed(paid.seed);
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
    touchRef.current = null;
    steerRef.current = 0;
    recorderRef.current?.releaseAll();
    setPhase("paused");
  }, [paid, setPhase]);

  const finish = useCallback(() => {
    const game = gameRef.current;
    const recorder = recorderRef.current;
    if (!game || !recorder || !seed) return;
    const log = recorder.toLog();
    const claim = { score: game.playerPoints, hash: game.hash() };
    const runId = runIdRef.current;
    setOutcome({
      verdict: "checking",
      reason: null,
      score: game.playerPoints,
      cpu: game.cpuPoints,
      rally: game.longestRally,
      hash: claim.hash,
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
    void verifyFreeRun({ game: "paddle", challenge, seed, log, claim }).then((result) => {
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
        steer(game, recorder);
        game.step(recorder.take(game.tick));
        if (game.playerPoints > pointsRef.current.you) sfx.play("clear");
        else if (game.cpuPoints > pointsRef.current.cpu) sfx.play("lock");
        pointsRef.current = { you: game.playerPoints, cpu: game.cpuPoints };
        acc -= STEP_MS;
        steps++;
      }
      draw();
      setYou(game.playerPoints);
      setCpu(game.cpuPoints);
      setRally(game.longestRally);
      setSeconds(Math.ceil(game.ticksRemaining / pong.TICKS_PER_SECOND));
      if (game.over) {
        finish();
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, draw, finish, sfx, steer]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const current = phaseRef.current;
      if (event.type === "keydown" && event.code === "Enter" && (current === "ready" || current === "paused")) {
        event.preventDefault();
        start();
        return;
      }
      if (event.type === "keydown" && event.code === "Escape") {
        if (current === "running") pause();
        else if (current === "paused") start();
        return;
      }
      const key = KEYMAP[event.code];
      if (key === undefined || current !== "running") return;
      event.preventDefault();
      if (event.type === "keydown" && event.repeat) return;
      recorderRef.current?.set(key, event.type === "keydown");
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

  const aim = (event: ReactPointerEvent<HTMLDivElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    touchRef.current = { id: event.pointerId, target: Math.round(ratio * pong.FIELD_H) };
  };
  const onDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || phaseRef.current !== "running") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    aim(event);
  };
  const onDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (touchRef.current?.id === event.pointerId) aim(event);
  };
  const onDragEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (touchRef.current?.id === event.pointerId) releaseSteer();
  };

  const title = paid
    ? "Paddle Duel: ranked vault run"
    : challenge === "random"
      ? "Paddle Duel: random seed"
      : day
        ? `Paddle Duel: daily challenge, ${formatDay(day)}`
        : "Paddle Duel";

  return (
    <div className="play">
      <section className="win play__window" aria-labelledby="paddle-title">
        <div className="win__title">
          <PaddleIcon size={16} />
          <h1 id="paddle-title">{title}</h1>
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
          <button type="button" className="menubar__item" aria-expanded={showControls} aria-controls="paddle-controls" onClick={() => setShowControls((v) => !v)}>
            Controls
          </button>
        </div>
        <div className="play__body">
          <div className="hud sunken">
            <div className="hud__counter">
              <span className="lcd__label">You</span>
              <Lcd value={you} digits={2} label="Your points" />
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
            className={`stage stage--fit paddle__stage${phase === "running" ? " touch-surface" : ""}`}
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
          >
            <canvas ref={canvasRef} className="sunken canvas-fit" aria-hidden />
            {phase === "ready" && bootError && (
              <div className="dialog" role="dialog" aria-labelledby="paddle-boot">
                <div className="win__title">
                  <h2 id="paddle-boot">Can&apos;t start</h2>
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
              <div className="dialog" role="dialog" aria-labelledby="paddle-loading">
                <div className="win__title">
                  <h2 id="paddle-loading">Loading</h2>
                </div>
                <div className="dialog__body">
                  <p>Getting the seed from the server…</p>
                </div>
              </div>
            )}
            {phase === "ready" && !bootError && seed && (
              <div className="dialog" role="dialog" aria-labelledby="paddle-ready">
                <div className="win__title">
                  <h2 id="paddle-ready">Ready?</h2>
                </div>
                <div className="dialog__body">
                  <p>Two minutes. Move your paddle and send the ball past the computer.</p>
                  <p className="touch-only">Drag up and down on the court. Your paddle follows your finger.</p>
                  <button type="button" className="btn btn--primary btn--big" onClick={start} autoFocus>
                    Start <span className="kbd-hint">(Enter)</span>
                  </button>
                </div>
              </div>
            )}
            {phase === "paused" && (
              <div className="dialog" role="dialog" aria-labelledby="paddle-paused">
                <div className="win__title">
                  <h2 id="paddle-paused">Paused</h2>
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
                title="Time's up!"
                score={outcome.score}
                detail={`You ${outcome.score} · Opponent ${outcome.cpu} · Best rally ${outcome.rally}`}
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
          <p className="paddle__meta">
            <span>Opponent {cpu}</span>
            <span>Longest rally {rally}</span>
          </p>        </div>
        <div className="win__statusbar">
          <span>Seed {seed ? `${seed.slice(0, 8)}…${seed.slice(-4)}` : "…"}</span>
          <span>Rules {pong.PADDLE_RULESET_ID}</span>
          <span>Fixed 60 ticks/s</span>
        </div>
      </section>
      {showControls && (
        <section className="win play__controls" id="paddle-controls" aria-labelledby="paddle-controls-title">
          <div className="win__title">
            <KeycapIcon />
            <h2 id="paddle-controls-title">Controls</h2>
          </div>
          <div className="win__body">
            <p className="touch-help touch-only">Drag up and down anywhere on the court. Your paddle slides toward your finger.</p>
            <table className="controls-table keys-only">
              <tbody>
                <tr>
                  <td>
                    <kbd className="keycap">↑</kbd> <kbd className="keycap">W</kbd>
                  </td>
                  <td>Move up</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">↓</kbd> <kbd className="keycap">S</kbd>
                  </td>
                  <td>Move down</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">Esc</kbd>
                  </td>
                  <td>Pause (free play only)</td>
                </tr>
              </tbody>
            </table>
            <p className="muted controls-scoring">Hit the ball with the end of your paddle to send it steep. The computer is slower and a little late.</p>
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
      game: "paddle",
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
    <div className="dialog dialog--result" role="dialog" aria-labelledby="paddle-result">
      <div className="win__title">
        <h2 id="paddle-result">Time&apos;s up!</h2>
      </div>
      <div className="dialog__body">
        <p className="result__score pixel" aria-label={`Score ${outcome.score}`}>
          {outcome.score.toLocaleString()}
        </p>
        <p className="muted">
          You {outcome.score} · Opponent {outcome.cpu} · Best rally {outcome.rally}
        </p>
        <VerdictLine outcome={outcome} />
        {savedRank ? (
          <p>
            Saved. You are <strong>#{savedRank}</strong> on {challenge === "daily" ? "today's" : "the random-seed"} board.{" "}
            <Link href="/leaderboard?game=paddle">View leaderboard</Link>
          </p>
        ) : outcome.verdict === "verified" ? (
          <form className="result__form" onSubmit={onSave} noValidate>
            <label className="field" htmlFor="paddle-name">
              Name for the leaderboard
              <input id="paddle-name" className="input" value={name} maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} autoFocus />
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
