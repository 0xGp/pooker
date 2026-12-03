"use client";

import "./ciphercheck.css";
import { useMemo, useState } from "react";
import { ciphercheck } from "@skill-arena/engine";
import { useSound } from "../SoundProvider";

type Mode = "cpu" | "hotseat";
type Seat = ciphercheck.Side;

type ChatMsg = {
  id: number;
  from: Seat | "system";
  channel: "table" | "sealed";
  text: string;
  to?: Seat;
};

function pieceClass(cell: number): string {
  if (cell === 1) return "cc-piece is-you";
  if (cell === 2) return "cc-piece is-you is-king";
  if (cell === 3) return "cc-piece is-enemy";
  if (cell === 4) return "cc-piece is-enemy is-king";
  return "";
}

function seatShort(s: Seat): string {
  return s === "player" ? "Gold" : "Gray";
}

export function CiphercheckGame() {
  const { muted, toggleMuted, sfx } = useSound();
  const [mode, setMode] = useState<Mode>("hotseat");
  const [viewer, setViewer] = useState<Seat>("player");
  const [match, setMatch] = useState(() => ciphercheck.CiphercheckMatch.start());
  const [selected, setSelected] = useState<number | null>(null);
  const [log, setLog] = useState("Two players on one phone: play as Gold, then pass it. You only see nearby enemies.");
  const [tick, setTick] = useState(0);
  const [chat, setChat] = useState<ChatMsg[]>([
    {
      id: 1,
      from: "system",
      channel: "table",
      text: "Open chat = everyone can read. Secret chat = only you and the other player.",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [channel, setChannel] = useState<"table" | "sealed">("table");
  const [msgId, setMsgId] = useState(2);
  const [bank, setBank] = useState(100);
  const [howOpen, setHowOpen] = useState(true);

  const state = useMemo(() => {
    void tick;
    return match.state;
  }, [match, tick]);

  const visible = useMemo(() => {
    void tick;
    return match.visibleFor(viewer);
  }, [match, tick, viewer]);

  const moves = useMemo(() => {
    void tick;
    return match.movesFor(viewer);
  }, [match, tick, viewer]);

  const targets = useMemo(() => {
    if (selected === null) return new Set<number>();
    return new Set(moves.filter((m) => m.from === selected).map((m) => m.to));
  }, [moves, selected]);

  const restart = (nextMode: Mode = mode) => {
    sfx.unlock();
    setMode(nextMode);
    setMatch(ciphercheck.CiphercheckMatch.start());
    setViewer("player");
    setSelected(null);
    setTick(0);
    setLog(
      nextMode === "hotseat"
        ? "Pass-the-phone: Gold moves first. After your turn, hand the phone over."
        : "You are Gold. The computer is Gray. Far pieces stay hidden until you get close.",
    );
    setBank(100);
    setChat([
      {
        id: 1,
        from: "system",
        channel: "table",
        text: "Tip: pay coins to Peek the middle of the board. The other player will see that you peeked.",
      },
    ]);
    sfx.play("start");
  };

  const castGlimpse = () => {
    const cost = ciphercheck.GLIMPSE_COST;
    if (bank < cost) {
      setLog(`You need ${cost} coins to Peek.`);
      return;
    }
    try {
      const result = match.castGlimpse(viewer);
      setBank((b) => b - result.cost);
      setTick((t) => t + 1);
      setLog(`Peek is on for this turn — you can see pieces in the middle of the board (−${result.cost} coins).`);
      setChat((c) => [
        ...c,
        {
          id: msgId,
          from: "system",
          channel: "table",
          text: result.notify,
        },
      ]);
      setMsgId((n) => n + 1);
      sfx.play("clear");
    } catch (err) {
      setLog(err instanceof Error ? err.message : "Can't Peek right now");
    }
  };

  const syncViewerAfterMove = (moved: Seat) => {
    if (mode === "cpu") {
      setViewer("player");
      return;
    }
    if (match.state.winner) return;
    if (match.state.mustContinue === null && match.state.turn !== moved) {
      setViewer(match.state.turn);
      setLog(`Pass the phone → ${seatShort(match.state.turn)}'s turn. Far enemies stay hidden.`);
    }
  };

  const onCell = (i: number) => {
    if (state.winner) return;
    if (mode === "hotseat" && state.turn !== viewer) {
      setLog(`Not your turn. Switch to ${seatShort(state.turn)} or wait.`);
      return;
    }
    if (state.turn !== viewer) return;

    const cell = visible[i]!;
    const mine = viewer === "player" ? ciphercheck.isPlayer : ciphercheck.isCpu;

    if (selected !== null && targets.has(i)) {
      const move = moves.find((m) => m.from === selected && m.to === i);
      if (!move) return;
      try {
        match.apply(move, viewer);
        setSelected(null);
        setTick((t) => t + 1);
        sfx.play(move.capture !== null ? "clear" : "move");
        setLog(move.capture !== null ? "You took a piece!" : "Moved.");

        if (mode === "cpu" && !match.state.winner && match.state.turn === "cpu") {
          const hops = match.cpuMove();
          setTick((t) => t + 1);
          if (hops.some((h) => h.capture !== null)) setLog((p) => `${p} Computer took a piece.`);
          else if (hops.length > 0) setLog((p) => `${p} Computer moved.`);
        } else {
          syncViewerAfterMove(viewer);
        }

        if (match.state.winner && match.state.winner !== "draw") {
          sfx.play(match.state.winner === "player" ? "quad" : "over");
          setLog(`${seatShort(match.state.winner)} wins!`);
        }
      } catch (err) {
        setLog(err instanceof Error ? err.message : "That move isn't allowed");
      }
      return;
    }

    if (mine(cell as 1 | 2 | 3 | 4)) {
      if (moves.some((m) => m.from === i)) {
        setSelected(i);
        setLog("Now tap a glowing square. If you can jump, you must jump.");
        sfx.play("hold");
      }
    } else {
      setSelected(null);
    }
  };

  const sendChat = () => {
    const text = draft.trim();
    if (!text) return;
    const to: Seat = viewer === "player" ? "cpu" : "player";
    const msg: ChatMsg =
      channel === "sealed"
        ? { id: msgId, from: viewer, channel, text, to }
        : { id: msgId, from: viewer, channel, text };
    setMsgId((n) => n + 1);
    setChat((c) => [...c, msg]);
    setDraft("");
    sfx.play("move");
  };

  const visibleChat = chat.filter((m) => {
    if (m.channel === "table" || m.from === "system") return true;
    if (m.from === viewer || m.to === viewer) return true;
    return false;
  });

  const youCount = ciphercheck.countSide(state.cells, viewer);
  const enemySide: Seat = viewer === "player" ? "cpu" : "player";
  const seenEnemy = useMemo(() => {
    let n = 0;
    for (let i = 0; i < visible.length; i++) {
      const c = visible[i]!;
      if (enemySide === "cpu" ? ciphercheck.isCpu(c as 3 | 4) : ciphercheck.isPlayer(c as 1 | 2)) n++;
    }
    return n;
  }, [visible, enemySide]);
  const trueEnemy = ciphercheck.countSide(state.cells, enemySide);

  return (
    <div className="cc">
      {/* Header */}
      <header className="cc-header">
        <div className="cc-header__brand">
          HIDDEN CHECKERS
          <small>See enemies when you get close · pay to peek</small>
        </div>
        <div className="cc-header__stats" aria-label="Match stats">
          <div className="cc-pill">
            <strong>{state.winner ? "Done" : seatShort(state.turn)}</strong>
            <span>Turn</span>
          </div>
          <div className="cc-pill">
            <strong>{bank}</strong>
            <span>Coins</span>
          </div>
          <div className="cc-pill">
            <strong>
              {seenEnemy}/{trueEnemy}
            </strong>
            <span>Seen</span>
          </div>
        </div>
        <div className="cc-header__actions">
          <button type="button" className="cc-btn" onClick={() => setHowOpen(true)}>
            How to play
          </button>
          <button type="button" className="cc-btn" onClick={() => restart(mode)}>
            New game
          </button>
          <button
            type="button"
            className="cc-btn cc-btn--ghost"
            onClick={() => {
              toggleMuted();
              sfx.unlock();
            }}
          >
            {muted ? "Sound off" : "Sound on"}
          </button>
        </div>
      </header>

      {howOpen && (
        <div
          className="cc-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cc-how-offline-title"
          onClick={() => setHowOpen(false)}
        >
          <div className="cc-modal__card" onClick={(e) => e.stopPropagation()}>
            <h2 id="cc-how-offline-title" className="cc-modal__title">
              How to play
            </h2>
            <ol className="cc-modal__list">
              <li>
                <strong>Move</strong> — tap your piece, then a glowing square. Jumps are forced.
              </li>
              <li>
                <strong>Fog</strong> — far pieces stay hidden until you get close.
              </li>
              <li>
                <strong>Peek</strong> — pay coins to see the middle for one turn.
              </li>
              <li>
                <strong>Kings</strong> — crown on the far row; kings fly any distance on diagonals.
              </li>
              <li>
                <strong>Chat</strong> — open = everyone; secret = only you two.
              </li>
            </ol>
            <button type="button" className="cc-btn cc-btn--spell" onClick={() => setHowOpen(false)}>
              Got it · play
            </button>
          </div>
        </div>
      )}

      <div className="cc-shell">
        {/* Left — controls */}
        <aside className="cc-pane cc-pane--left" aria-label="Left panel">
          <span className="cc-pane__label">A · PLAY</span>
          <h2 className="cc-pane__title">Your moves</h2>
          <p className="cc-pane__text">Pick a mode, then tap your piece on the board.</p>

          <div className="cc-modes">
            <button
              type="button"
              className={`cc-mode ${mode === "hotseat" ? "is-on" : ""}`}
              onClick={() => restart("hotseat")}
            >
              Two players
            </button>
            <button
              type="button"
              className={`cc-mode ${mode === "cpu" ? "is-on" : ""}`}
              onClick={() => restart("cpu")}
            >
              vs Computer
            </button>
          </div>

          {mode === "hotseat" && (
            <div className="cc-seat-bar">
              <button
                type="button"
                className={`cc-mode ${viewer === "player" ? "is-on" : ""}`}
                onClick={() => {
                  setViewer("player");
                  setSelected(null);
                  setTick((t) => t + 1);
                }}
              >
                Gold
              </button>
              <button
                type="button"
                className={`cc-mode ${viewer === "cpu" ? "is-on" : ""}`}
                onClick={() => {
                  setViewer("cpu");
                  setSelected(null);
                  setTick((t) => t + 1);
                }}
              >
                Gray
              </button>
              <span className="cc-seat-note">Pieces: {youCount} · move only on your turn</span>
            </div>
          )}

          <div className="cc-spell">
            <strong>Pay to Peek</strong>
            <p>
              Spend {ciphercheck.GLIMPSE_COST} coins to see the middle for one turn. Getting next to someone is free.
              They&apos;ll know you peeked.
            </p>
            <button
              type="button"
              className="cc-btn cc-btn--spell"
              disabled={!!state.winner || (state.peekLeft[viewer] ?? 0) > 0 || bank < ciphercheck.GLIMPSE_COST}
              onClick={castGlimpse}
            >
              {(state.peekLeft[viewer] ?? 0) > 0
                ? "Peek is on"
                : `Peek (−${ciphercheck.GLIMPSE_COST})`}
            </button>
          </div>

          <p className="cc-log" role="status">
            {log}
          </p>

          {state.winner && state.winner !== "draw" && (
            <p className="cc-over">{seatShort(state.winner)} wins!</p>
          )}

        </aside>

        {/* Center — board */}
        <section className="cc-pane cc-pane--center" aria-label="Board">
          <span className="cc-pane__label">B · BOARD</span>
          <div className={`cc-board-wrap ${(state.peekLeft[viewer] ?? 0) > 0 ? "is-peeking" : ""}`}>
            <div className="cc-legend">
              <span>Gold = you / P1</span>
              <span>Gray = other side</span>
              <span>Empty dark = empty or hidden</span>
              {(state.peekLeft[viewer] ?? 0) > 0 && (
                <span className="cc-legend__glow">Peek glow = middle row you paid to see</span>
              )}
            </div>
            <div
              className={`cc-board ${(state.peekLeft[viewer] ?? 0) > 0 ? "is-peeking" : ""}`}
              role="grid"
              aria-label="Checkers board"
            >
              {Array.from({ length: ciphercheck.CELLS }, (_, i) => {
                const row = (i / ciphercheck.BOARD) | 0;
                const col = i % ciphercheck.BOARD;
                const dark = ciphercheck.isDark(row, col);
                const cell = visible[i]!;
                const peekGlow =
                  (state.peekLeft[viewer] ?? 0) > 0 &&
                  (ciphercheck.BATTLE_LINE_ROWS as readonly number[]).includes(row);
                return (
                  <button
                    key={i}
                    type="button"
                    className={[
                      "cc-cell",
                      dark ? "is-dark" : "is-light",
                      selected === i ? "is-sel" : "",
                      targets.has(i) ? "is-target" : "",
                      peekGlow ? "is-peek" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    disabled={!dark || !!state.winner}
                    onClick={() => onCell(i)}
                    aria-label={`Square ${row + 1},${col + 1}`}
                  >
                    {cell > 0 ? (
                      <span className={`${pieceClass(cell)}${peekGlow ? " is-peek-piece" : ""}`} />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right — chat + tips */}
        <aside className="cc-pane cc-pane--right" aria-label="Right panel">
          <span className="cc-pane__label">C · CHAT</span>
          <h2 className="cc-pane__title">Talk</h2>

          <div className="cc-chat">
            <div className="cc-chat__head">
              <strong>Messages</strong>
              <span>{channel === "table" ? "Open" : "Secret"}</span>
            </div>
            <ul className="cc-chat__list">
              {visibleChat.map((m) => (
                <li
                  key={m.id}
                  className={`cc-chat__msg ${m.channel === "sealed" ? "is-sealed" : ""} ${m.from === "system" ? "is-sys" : ""}`}
                >
                  <span className="cc-chat__who">
                    {m.from === "system"
                      ? "Game"
                      : m.channel === "sealed"
                        ? `${seatShort(m.from)} → ${seatShort(m.to!)} (secret)`
                        : seatShort(m.from)}
                  </span>
                  {m.text}
                </li>
              ))}
            </ul>
            <div className="cc-chat__compose">
              <div className="cc-chat__channels">
                <button
                  type="button"
                  className={`cc-mode ${channel === "table" ? "is-on" : ""}`}
                  onClick={() => setChannel("table")}
                >
                  Open
                </button>
                <button
                  type="button"
                  className={`cc-mode ${channel === "sealed" ? "is-on" : ""}`}
                  onClick={() => setChannel("sealed")}
                >
                  Secret
                </button>
              </div>
              <div className="cc-chat__row">
                <input
                  className="cc-chat__input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") sendChat();
                  }}
                  placeholder={
                    channel === "sealed"
                      ? `Secret to ${seatShort(viewer === "player" ? "cpu" : "player")}…`
                      : "Say something…"
                  }
                  aria-label="Message"
                />
                <button type="button" className="cc-btn" onClick={sendChat}>
                  Send
                </button>
              </div>
            </div>
          </div>

        </aside>
      </div>
    </div>
  );
}
