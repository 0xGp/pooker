"use client";

import "./sudoku.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { parseSeedHex, sudoku } from "@skill-arena/engine";
import { fetchTodayChallenge, saveFreeRun, verifyFreeRun } from "../../lib/arena-api";
import { loadPlayerName, savePlayerName } from "../../lib/local-scores";
import { formatDay, NAME_PATTERN, utcDay, type ChallengeKind } from "../../lib/scores";
import { submitPaidRun, type PaidTicket } from "../../lib/vault-api";
import { CheckIcon, CloseIcon, CrossIcon, KeycapIcon, SudokuIcon } from "../icons";
import { Lcd } from "../Lcd";
import { MuteButton } from "../MuteButton";
import { PaidResult } from "../paid/PaidResult";
import { useSound } from "../SoundProvider";

type Game = InstanceType<typeof sudoku.SudokuGame>;
type Phase = "ready" | "running" | "paused" | "over";

const STEP_MS = 1000 / sudoku.TICKS_PER_SECOND;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

interface RunOutcome {
  verdict: "checking" | "verified" | "rejected";
  reason: string | null;
  score: number;
  mistakes: number;
  ticks: number;
  hash: string;
  log: sudoku.SudokuRunLog;
  end: sudoku.EndReason;
  rank: number | null;
}

function randomSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function firstEmpty(game: Game): number {
  for (let i = 0; i < 81; i++) if (game.givens[i] === 0) return i;
  return 0;
}

export function SudokuGame({ paid }: { paid?: PaidTicket }) {
  const { sfx } = useSound();
  const [challenge, setChallenge] = useState<ChallengeKind>("daily");
  const [day, setDay] = useState<string | null>(null);
  const [seed, setSeed] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [phase, setPhaseState] = useState<Phase>("ready");
  const [grid, setGrid] = useState<number[]>([]);
  const [givens, setGivens] = useState<number[]>([]);
  const [solution, setSolution] = useState<number[]>([]);
  const [clues, setClues] = useState(0);
  const [selected, setSelected] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [showControls, setShowControls] = useState(true);

  const gameRef = useRef<Game | null>(null);
  const eventsRef = useRef<sudoku.Placement[]>([]);
  const phaseRef = useRef<Phase>("ready");
  const runIdRef = useRef(0);
  const finishedRef = useRef(false);

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const publish = useCallback((game: Game) => {
    setGrid(Array.from(game.grid));
    setMistakes(game.mistakes);
    setSeconds(Math.floor(game.tick / sudoku.TICKS_PER_SECOND));
  }, []);

  const newRun = useCallback(
    (kind: ChallengeKind) => {
      const request = ++runIdRef.current;
      gameRef.current = null;
      eventsRef.current = [];
      finishedRef.current = false;
      setChallenge(kind);
      setSeed(null);
      setDay(null);
      setOutcome(null);
      setBootError(null);
      setGrid([]);
      setPhase("ready");
      void (async () => {
        try {
          const issued = kind === "daily" ? await fetchTodayChallenge("sudoku") : { day: utcDay(), seed: randomSeed() };
          if (request !== runIdRef.current) return;
          const game = new sudoku.SudokuGame(parseSeedHex(issued.seed));
          gameRef.current = game;
          setDay(issued.day);
          setSeed(issued.seed);
          setGivens(Array.from(game.givens));
          setSolution(Array.from(game.solution));
          setClues(game.clues);
          setSelected(firstEmpty(game));
          publish(game);
        } catch (error) {
          if (request !== runIdRef.current) return;
          setBootError(error instanceof Error ? error.message : "Could not start a puzzle.");
        }
      })();
    },
    [publish, setPhase],
  );

  const paidStartedRef = useRef<string | null>(null);
  useEffect(() => {
    if (paid) {
      if (paidStartedRef.current === paid.ticket) return;
      paidStartedRef.current = paid.ticket;
      const game = new sudoku.SudokuGame(parseSeedHex(paid.seed));
      gameRef.current = game;
      eventsRef.current = [];
      finishedRef.current = false;
      setSeed(paid.seed);
      setGivens(Array.from(game.givens));
      setSolution(Array.from(game.solution));
      setClues(game.clues);
      setSelected(firstEmpty(game));
      publish(game);
      sfx.unlock();
      sfx.play("start");
      setPhase("running");
      return;
    }
    const kind = new URLSearchParams(window.location.search).get("seed") === "random" ? "random" : "daily";
    newRun(kind);
  }, [newRun, paid, publish, sfx, setPhase]);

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

  const finish = useCallback(
    (game: Game) => {
      if (!seed || finishedRef.current) return;
      finishedRef.current = true;
      const log: sudoku.SudokuRunLog = { v: 1, ruleset: sudoku.SUDOKU_RULESET_ID, events: eventsRef.current.slice() };
      const claim = { score: game.score, hash: game.hash() };
      const runId = runIdRef.current;
      setOutcome({
        verdict: game.solved ? "checking" : "rejected",
        reason: game.solved ? null : "puzzle was not solved",
        score: game.score,
        mistakes: game.mistakes,
        ticks: game.tick,
        hash: claim.hash,
        log,
        end: game.over ?? "time",
        rank: null,
      });
      sfx.play(game.solved ? "quad" : "over");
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
      if (!game.solved) return;
      void verifyFreeRun({ game: "sudoku", challenge, seed, log, claim }).then((result) => {
        if (runId !== runIdRef.current) return;
        setOutcome((prev) => {
          if (!prev || prev.hash !== claim.hash) return prev;
          return result.ok ? { ...prev, verdict: "verified", reason: null } : { ...prev, verdict: "rejected", reason: result.error };
        });
      });
    },
    [challenge, paid, seed, sfx, setPhase],
  );

  const place = useCallback(
    (digit: number) => {
      const game = gameRef.current;
      if (!game || phaseRef.current !== "running" || game.over) return;
      if (game.givens[selected] !== 0 || game.grid[selected] === digit) return;
      const events = eventsRef.current;
      let sameTick = 0;
      for (let i = events.length - 1; i >= 0 && events[i]![0] === game.tick; i--) sameTick++;
      if (sameTick >= sudoku.MAX_EVENTS_PER_TICK) {
        game.advance();
        if (game.over) {
          finish(game);
          return;
        }
      }
      events.push([game.tick, selected, digit]);
      game.place(selected, digit);
      if (digit !== 0) sfx.play(paid || game.grid[selected] === game.solution[selected] ? "lock" : "move");
      publish(game);
      if (game.over) finish(game);
    },
    [finish, paid, publish, selected, sfx],
  );

  useEffect(() => {
    if (phase !== "running") return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const frame = (now: number) => {
      const game = gameRef.current;
      if (!game || game.over) return;
      acc += Math.min(now - last, 250);
      last = now;
      let stepped = false;
      while (acc >= STEP_MS && !game.over) {
        game.advance();
        acc -= STEP_MS;
        stepped = true;
      }
      if (stepped) setSeconds(Math.floor(game.tick / sudoku.TICKS_PER_SECOND));
      if (game.over) {
        finish(game);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, finish]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.type !== "keydown") return;
      const current = phaseRef.current;
      if (event.code === "Enter" && (current === "ready" || current === "paused")) {
        event.preventDefault();
        start();
        return;
      }
      if (event.code === "Escape") {
        if (current === "running") pause();
        else if (current === "paused") start();
        return;
      }
      if (current !== "running") return;
      if (event.code === "ArrowLeft") setSelected((cell) => (cell % 9 === 0 ? cell : cell - 1));
      else if (event.code === "ArrowRight") setSelected((cell) => (cell % 9 === 8 ? cell : cell + 1));
      else if (event.code === "ArrowUp") setSelected((cell) => (cell < 9 ? cell : cell - 9));
      else if (event.code === "ArrowDown") setSelected((cell) => (cell > 71 ? cell : cell + 9));
      else if (event.code === "Backspace" || event.code === "Delete") place(0);
      else if (/^Digit[1-9]$/.test(event.code)) place(Number(event.code.slice(5)));
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [place, start, pause]);

  const title = paid
    ? "Sudoku: ranked vault run"
    : challenge === "random"
      ? "Sudoku: random puzzle"
      : day
        ? `Sudoku: daily puzzle, ${formatDay(day)}`
        : "Sudoku";
  const hidden = phase === "ready" || phase === "paused";
  // A ranked run does not reveal right or wrong digits until it ends.
  const revealWrong = !paid || phase === "over";
  const filled = grid.filter((d, i) => d !== 0 && givens[i] === 0).length;
  const selectedRow = (selected / 9) | 0;
  const selectedCol = selected % 9;
  const selectedBox = ((selectedRow / 3) | 0) * 3 + ((selectedCol / 3) | 0);

  return (
    <div className="play">
      <section className="win play__window" aria-labelledby="sudoku-title">
        <div className="win__title">
          <SudokuIcon size={16} />
          <h1 id="sudoku-title">{title}</h1>
          <MuteButton />
          <Link href="/" className="title-btn" aria-label="Close game and return to the lobby" title="Back to lobby">
            <CloseIcon />
          </Link>
        </div>
        <div className="menubar" role="toolbar" aria-label="Game options">
          {!paid && (
            <>
              <button type="button" className="menubar__item" onClick={() => newRun("daily")}>
                New daily puzzle
              </button>
              <button type="button" className="menubar__item" onClick={() => newRun("random")}>
                New random puzzle
              </button>
            </>
          )}
          <button type="button" className="menubar__item" aria-expanded={showControls} aria-controls="sudoku-controls" onClick={() => setShowControls((v) => !v)}>
            Controls
          </button>
        </div>
        <div className="play__body">
          <div className="hud sunken">
            {revealWrong ? (
              <div className="hud__counter">
                <span className="lcd__label">Mistakes</span>
                <Lcd value={mistakes} digits={2} label="Mistakes" />
              </div>
            ) : (
              <div className="hud__counter">
                <span className="lcd__label">Filled</span>
                <Lcd value={filled} digits={2} label="Cells filled" />
              </div>
            )}
            {paid ? (
              <Link href="/vaults" className="btn hud__start" aria-disabled={phase !== "over"}>
                {phase === "over" ? "Back to vaults" : "Ranked run"}
              </Link>
            ) : (
              <button type="button" className="btn btn--primary hud__start" onClick={phase === "running" ? pause : phase === "over" ? () => newRun(challenge) : start}>
                {phase === "running" ? "Pause" : phase === "paused" ? "Resume" : phase === "over" ? "New puzzle" : "Start"}
              </button>
            )}
            <div className="hud__counter hud__counter--right">
              <span className="lcd__label">Time</span>
              <Lcd value={seconds} digits={3} label="Seconds elapsed" />
            </div>
          </div>
          <div className="stage">
            {grid.length === 81 && (
              <div className="sudoku-grid" role="grid" aria-label={`Sudoku, ${clues} clues`}>
                {grid.map((digit, index) => {
                  const row = (index / 9) | 0;
                  const col = index % 9;
                  const box = ((row / 3) | 0) * 3 + ((col / 3) | 0);
                  const given = !hidden && givens[index] !== 0;
                  const wrong = !hidden && revealWrong && digit !== 0 && digit !== solution[index];
                  const same = !hidden && digit !== 0 && digit === grid[selected] && index !== selected;
                  const peer = !hidden && index !== selected && (row === selectedRow || col === selectedCol || box === selectedBox);
                  const className = [
                    "sudoku-cell",
                    col % 3 === 2 ? "sudoku-cell--edge-r" : "",
                    row % 3 === 2 ? "sudoku-cell--edge-b" : "",
                    given ? "is-given" : "",
                    wrong ? "is-wrong" : "",
                    same ? "is-same" : "",
                    peer && !same && !wrong ? "is-peer" : "",
                    !hidden && index === selected ? "is-selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <button
                      key={index}
                      type="button"
                      role="gridcell"
                      className={className}
                      aria-selected={index === selected}
                      aria-label={hidden ? `Row ${row + 1}, column ${col + 1}` : `Row ${row + 1}, column ${col + 1}, ${given ? "given" : digit ? "entered" : "empty"} ${digit || ""}`.trim()}
                      disabled={hidden}
                      onClick={() => setSelected(index)}
                    >
                      {hidden ? "" : digit || ""}
                    </button>
                  );
                })}
              </div>
            )}
            {phase === "ready" && bootError && (
              <div className="dialog" role="dialog" aria-labelledby="sudoku-boot">
                <div className="win__title">
                  <h2 id="sudoku-boot">Can&apos;t start</h2>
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
              <div className="dialog" role="dialog" aria-labelledby="sudoku-loading">
                <div className="win__title">
                  <h2 id="sudoku-loading">Loading</h2>
                </div>
                <div className="dialog__body">
                  <p>Building today&apos;s puzzle…</p>
                </div>
              </div>
            )}
            {phase === "ready" && !bootError && seed && (
              <div className="dialog" role="dialog" aria-labelledby="sudoku-ready">
                <div className="win__title">
                  <h2 id="sudoku-ready">Ready?</h2>
                </div>
                <div className="dialog__body">
                  <p>{clues} clues. Faster solves score higher. Each wrong digit costs points, even if you fix it.</p>
                  <p className="touch-only">Tap a cell, then tap a number below the grid.</p>
                  <button type="button" className="btn btn--primary btn--big" onClick={start} autoFocus>
                    Start <span className="kbd-hint">(Enter)</span>
                  </button>
                </div>
              </div>
            )}
            {phase === "paused" && (
              <div className="dialog" role="dialog" aria-labelledby="sudoku-paused">
                <div className="win__title">
                  <h2 id="sudoku-paused">Paused</h2>
                </div>
                <div className="dialog__body">
                  <p>The clock is stopped.</p>
                  <button type="button" className="btn btn--primary" onClick={start} autoFocus>
                    Resume <span className="kbd-hint">(Esc)</span>
                  </button>
                </div>
              </div>
            )}
            {phase === "over" && outcome && paid && (
              <PaidResult
                title={outcome.end === "solved" ? "Solved" : "Time's up!"}
                score={outcome.score}
                detail={`${Math.floor(outcome.ticks / sudoku.TICKS_PER_SECOND)}s · ${outcome.mistakes} mistake${outcome.mistakes === 1 ? "" : "s"}`}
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
          {grid.length === 81 && (
            <div className="sudoku-pad" role="group" aria-label="Number pad">
              {DIGITS.map((digit) => (
                <button key={digit} type="button" className="btn sudoku-pad__key" disabled={phase !== "running"} onClick={() => place(digit)}>
                  {digit}
                </button>
              ))}
              <button type="button" className="btn sudoku-pad__key sudoku-pad__erase" disabled={phase !== "running"} onClick={() => place(0)}>
                Erase
              </button>
            </div>
          )}
          <p className="sudoku__note">
            {paid ? "Ranked run: wrong digits stay hidden until the end, and each one still costs 2,000 points." : "Free play. Paid Sudoku vaults use a separate secret puzzle."}
          </p>
        </div>
        <div className="win__statusbar">
          <span>{clues ? `${clues} clues` : "…"}</span>
          <span>Rules {sudoku.SUDOKU_RULESET_ID}</span>
          <span>Fixed 60 ticks/s</span>
        </div>
      </section>
      {showControls && (
        <section className="win play__controls" id="sudoku-controls" aria-labelledby="sudoku-controls-title">
          <div className="win__title">
            <KeycapIcon />
            <h2 id="sudoku-controls-title">Controls</h2>
          </div>
          <div className="win__body">
            <p className="touch-help touch-only">Tap a cell to select it, then tap a number on the pad. Erase clears the cell.</p>
            <table className="controls-table keys-only">
              <tbody>
                <tr>
                  <td>
                    <kbd className="keycap">↑</kbd> <kbd className="keycap">↓</kbd> <kbd className="keycap">←</kbd> <kbd className="keycap">→</kbd>
                  </td>
                  <td>Move</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">1</kbd>–<kbd className="keycap">9</kbd>
                  </td>
                  <td>Enter a digit</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">Del</kbd>
                  </td>
                  <td>Clear the cell</td>
                </tr>
                <tr>
                  <td>
                    <kbd className="keycap">Esc</kbd>
                  </td>
                  <td>Pause</td>
                </tr>
              </tbody>
            </table>
            <p className="muted controls-scoring">Score starts at 100,000 and falls with every second and every mistake. Only a finished grid is saved.</p>
          </div>
        </section>
      )}
    </div>
  );
}

function VerdictLine({ outcome }: { outcome: RunOutcome }) {
  switch (outcome.verdict) {
    case "checking":
      return <p className="verdict">Checking the replay on the server…</p>;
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
          {outcome.reason === "puzzle was not solved" ? "Time's up. Only a finished puzzle can be saved." : `Replay check failed: ${outcome.reason ?? "unknown"}`}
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
  const elapsed = Math.floor(outcome.ticks / sudoku.TICKS_PER_SECOND);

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
      game: "sudoku",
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
    <div className="dialog dialog--result" role="dialog" aria-labelledby="sudoku-result">
      <div className="win__title">
        <h2 id="sudoku-result">{outcome.end === "solved" ? "Solved" : "Time's up"}</h2>
      </div>
      <div className="dialog__body">
        <p className="result__score pixel" aria-label={`Score ${outcome.score}`}>
          {outcome.score.toLocaleString()}
        </p>
        <p className="muted">
          {elapsed}s · {outcome.mistakes} mistakes
        </p>
        <VerdictLine outcome={outcome} />
        {savedRank ? (
          <p>
            Saved. You are <strong>#{savedRank}</strong> on {challenge === "daily" ? "today's" : "the random-seed"} board.{" "}
            <Link href="/leaderboard?game=sudoku">View leaderboard</Link>
          </p>
        ) : outcome.verdict === "verified" ? (
          <form className="result__form" onSubmit={onSave} noValidate>
            <label className="field" htmlFor="sudoku-name">
              Name for the leaderboard
              <input id="sudoku-name" className="input" value={name} maxLength={16} autoComplete="nickname" onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
            {error && <p className="field-error">{error}</p>}
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? "Saving…" : "Save score"}
            </button>
          </form>
        ) : null}
        <button type="button" className="btn" onClick={onAgain}>
          New puzzle
        </button>
      </div>
    </div>
  );
}
