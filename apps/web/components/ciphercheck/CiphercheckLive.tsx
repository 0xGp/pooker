"use client";

import "./ciphercheck.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ciphercheck } from "@skill-arena/engine";
import {
  cancelQueue,
  createMatch,
  exportKey,
  getView,
  joinQueue,
  listChat,
  loadDevice,
  peek,
  playMove,
  registerDevice,
  sendChat,
  type ChatMessage,
  type DeviceSession,
  type MatchView,
} from "../../lib/cc-api";
import { useSound } from "../SoundProvider";

type Phase = "boot" | "lobby" | "queue" | "play";

function pieceClass(cell: number): string {
  if (cell === 1) return "cc-piece is-you";
  if (cell === 2) return "cc-piece is-you is-king";
  if (cell === 3) return "cc-piece is-enemy";
  if (cell === 4) return "cc-piece is-enemy is-king";
  return "";
}

function shortAddr(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function mySide(role: MatchView["role"]): "player" | "cpu" | null {
  if (role === "p1") return "player";
  if (role === "p2") return "cpu";
  return null;
}

export function CiphercheckLive() {
  const { muted, toggleMuted, sfx } = useSound();
  const [phase, setPhase] = useState<Phase>("boot");
  const [device, setDevice] = useState<DeviceSession | null>(null);
  const [name, setName] = useState("");
  const [log, setLog] = useState("Register a name — we mint a wallet on this device.");
  const [busy, setBusy] = useState(false);
  const [matchId, setMatchId] = useState<string | null>(null);
  const [seatToken, setSeatToken] = useState<string | null>(null);
  const [view, setView] = useState<MatchView | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [bank, setBank] = useState(100);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [exported, setExported] = useState<string | null>(null);
  const [devWallet, setDevWallet] = useState<string | null>(null);

  useEffect(() => {
    const d = loadDevice();
    if (d) {
      setDevice(d);
      setPhase("lobby");
      setLog(`Welcome back, ${d.displayName}. Wallet ${shortAddr(d.address)}.`);
    } else {
      setPhase("lobby");
    }
  }, []);

  const refresh = useCallback(async (mid: string, token: string) => {
    const v = await getView(mid, token);
    setView(v);
    const c = await listChat(mid, token);
    setChat(c.messages);
    return v;
  }, []);

  // Poll match while playing (SSE backup)
  useEffect(() => {
    if (phase !== "play" || !matchId || !seatToken) return;
    let dead = false;
    const tick = async () => {
      try {
        if (!dead) await refresh(matchId, seatToken);
      } catch (e) {
        if (!dead) setLog(e instanceof Error ? e.message : "Sync failed");
      }
    };
    void tick();
    const id = setInterval(() => void tick(), 1200);
    return () => {
      dead = true;
      clearInterval(id);
    };
  }, [phase, matchId, seatToken, refresh]);

  // Queue poll
  useEffect(() => {
    if (phase !== "queue" || !device) return;
    let dead = false;
    const id = setInterval(() => {
      void (async () => {
        try {
          const q = await joinQueue(device);
          if (dead) return;
          if (q.status === "matched" && q.matchId && q.seatToken) {
            setMatchId(q.matchId);
            setSeatToken(q.seatToken);
            setPhase("play");
            setLog("Matched online. Fog is on — only nearby enemies show.");
            sfx.play("start");
            await refresh(q.matchId, q.seatToken);
          }
        } catch (e) {
          if (!dead) setLog(e instanceof Error ? e.message : "Queue error");
        }
      })();
    }, 1000);
    return () => {
      dead = true;
      clearInterval(id);
    };
  }, [phase, device, refresh, sfx]);

  const targets = useMemo(() => {
    if (!view || selected === null) return new Set<number>();
    return new Set(view.legalMoves.filter((m) => m.from === selected).map((m) => m.to));
  }, [view, selected]);

  const onRegister = async () => {
    setBusy(true);
    try {
      const d = await registerDevice(name.trim() || "Player");
      setDevice(d);
      setLog(`Wallet ready ${shortAddr(d.address)}. Export anytime. Play vs Computer or find a random rival.`);
      sfx.play("start");
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Register failed");
    } finally {
      setBusy(false);
    }
  };

  const onExport = async () => {
    if (!device) return;
    setBusy(true);
    try {
      const exp = await exportKey(device);
      setExported(exp.privateKey);
      setLog("Private key shown below — copy and keep offline.");
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  const startCpu = async () => {
    if (!device) return;
    setBusy(true);
    try {
      const m = await createMatch(device, "cpu");
      setMatchId(m.matchId);
      setSeatToken(m.seatToken);
      setDevWallet(m.devWallet ? `${m.devWallet.displayName} ${shortAddr(m.devWallet.address)}` : null);
      setBank(100);
      setSelected(null);
      setPhase("play");
      setLog(`vs Computer (${m.devWallet?.displayName ?? "CPU"}). You are Gold. Far Gray pieces stay hidden.`);
      sfx.play("start");
      await refresh(m.matchId, m.seatToken);
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Could not start");
    } finally {
      setBusy(false);
    }
  };

  const startRandom = async () => {
    if (!device) return;
    setBusy(true);
    try {
      setPhase("queue");
      setLog("Looking for a rival… worker pairs waiting players.");
      const q = await joinQueue(device);
      if (q.status === "matched" && q.matchId && q.seatToken) {
        setMatchId(q.matchId);
        setSeatToken(q.seatToken);
        setPhase("play");
        setLog("Matched! Fog checkers online.");
        sfx.play("start");
        await refresh(q.matchId, q.seatToken);
      }
    } catch (e) {
      setPhase("lobby");
      setLog(e instanceof Error ? e.message : "Queue failed");
    } finally {
      setBusy(false);
    }
  };

  const leaveQueue = async () => {
    if (!device) return;
    await cancelQueue(device).catch(() => undefined);
    setPhase("lobby");
    setLog("Left the queue.");
  };

  const onCell = async (i: number) => {
    if (!view || !matchId || !seatToken || view.winner) return;
    const side = mySide(view.role);
    if (!side || view.turn !== side) {
      setLog("Wait for your turn.");
      return;
    }
    if (selected === null) {
      if (view.legalMoves.some((m) => m.from === i)) setSelected(i);
      return;
    }
    if (selected === i) {
      setSelected(null);
      return;
    }
    const move = view.legalMoves.find((m) => m.from === selected && m.to === i);
    if (!move) {
      if (view.legalMoves.some((m) => m.from === i)) setSelected(i);
      return;
    }
    setBusy(true);
    try {
      const next = await playMove(matchId, seatToken, move);
      setView(next);
      setSelected(null);
      sfx.play(move.capture != null ? "clear" : "move");
      if (next.winner === "player" && view.role === "p1") {
        setLog("You win! Gold cleared the board.");
        sfx.play("quad");
      } else if (next.winner === "cpu" && view.role === "p2") {
        setLog("You win!");
        sfx.play("quad");
      } else if (next.winner) {
        setLog("Computer wins this round. Rematch from lobby.");
        sfx.play("over");
      } else if (next.notify) {
        setLog(next.notify);
      } else {
        setLog(`Move ${next.moveN}. Fog updates after every play.`);
      }
      const c = await listChat(matchId, seatToken);
      setChat(c.messages);
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Illegal move");
    } finally {
      setBusy(false);
    }
  };

  const onPeek = async () => {
    if (!matchId || !seatToken || !view) return;
    if (bank < view.glimpseCost) {
      setLog(`Need ${view.glimpseCost} coins to Peek.`);
      return;
    }
    setBusy(true);
    try {
      const next = await peek(matchId, seatToken);
      setView(next);
      setBank((b) => b - next.cost);
      setLog(next.peekNotify || "Peek is on for this turn.");
      sfx.play("clear");
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Peek failed");
    } finally {
      setBusy(false);
    }
  };

  const onSend = async () => {
    if (!matchId || !seatToken || !draft.trim()) return;
    try {
      await sendChat(matchId, seatToken, "table", draft.trim());
      setDraft("");
      const c = await listChat(matchId, seatToken);
      setChat(c.messages);
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Chat failed");
    }
  };

  const backLobby = () => {
    setPhase("lobby");
    setMatchId(null);
    setSeatToken(null);
    setView(null);
    setSelected(null);
    setChat([]);
    setLog("Lobby. vs Computer uses the house wallet. Random finds a human.");
  };

  const youCount = view ? view.cells.filter((c) => c === 1 || c === 2).length : 0;
  const seenEnemy = view ? view.cells.filter((c) => c === 3 || c === 4).length : 0;
  const side = view ? mySide(view.role) : null;
  const myTurn = !!(view && side && view.turn === side && !view.winner);

  return (
    <div className="cc">
      <header className="cc-header">
        <div className="cc-header__brand">
          Pooker · LIVE
          <small>
            {device
              ? `${device.displayName} · ${shortAddr(device.address)}`
              : "Fog checkers · auto wallet · online or vs Computer"}
          </small>
        </div>
        <div className="cc-header__actions">
          <div className="cc-header__stats">
            <div className="cc-pill">
              <strong>{bank}</strong>
              <span>coins</span>
            </div>
            <div className="cc-pill">
              <strong>{view?.moveN ?? 0}</strong>
              <span>moves</span>
            </div>
            <div className="cc-pill">
              <strong>{youCount}</strong>
              <span>yours</span>
            </div>
            <div className="cc-pill">
              <strong>{seenEnemy}</strong>
              <span>seen</span>
            </div>
          </div>
          <button
            type="button"
            className="cc-btn"
            onClick={() => {
              toggleMuted();
              sfx.unlock();
            }}
          >
            {muted ? "Sound off" : "Sound on"}
          </button>
        </div>
      </header>

      <div className="cc-shell">
        <aside className="cc-pane cc-pane--left" aria-label="Play">
          <span className="cc-pane__label">A · LIVE</span>
          <h2 className="cc-pane__title">How to win</h2>
          <p className="cc-pane__text">
            Capture every Gray piece (or trap them). Far enemies stay fogged until you walk up — or pay to Peek.
          </p>

          {!device && (
            <div className="cc-spell">
              <strong>Register this device</strong>
              <p>We auto-make a wallet. Export the key later.</p>
              <input
                className="cc-chat__input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                aria-label="Display name"
              />
              <button type="button" className="cc-btn cc-btn--spell" disabled={busy} onClick={() => void onRegister()}>
                Start · mint wallet
              </button>
            </div>
          )}

          {device && phase === "lobby" && (
            <div className="cc-modes">
              <button type="button" className="cc-mode is-on" disabled={busy} onClick={() => void startCpu()}>
                vs Computer
              </button>
              <button type="button" className="cc-mode" disabled={busy} onClick={() => void startRandom()}>
                Find random rival
              </button>
              <button type="button" className="cc-mode" disabled={busy} onClick={() => void onExport()}>
                Export key
              </button>
            </div>
          )}

          {phase === "queue" && (
            <div className="cc-spell">
              <strong>Searching…</strong>
              <p>Keep the worker running. Two waiting players get paired.</p>
              <button type="button" className="cc-btn" onClick={() => void leaveQueue()}>
                Cancel
              </button>
            </div>
          )}

          {phase === "play" && view && (
            <>
              <div className="cc-spell">
                <strong>Pay to Peek</strong>
                <p>
                  {view.glimpseCost} coins → see the middle for one turn. Opponent gets a notify.
                </p>
                <button
                  type="button"
                  className="cc-btn cc-btn--spell"
                  disabled={busy || !!view.winner || view.peekLeft > 0 || bank < view.glimpseCost || view.role === "guest"}
                  onClick={() => void onPeek()}
                >
                  {view.peekLeft > 0 ? "Peek is on" : `Peek (−${view.glimpseCost})`}
                </button>
              </div>
              <button type="button" className="cc-btn" onClick={backLobby}>
                Leave to lobby
              </button>
            </>
          )}

          <p className="cc-log" role="status">
            {log}
          </p>
          {devWallet && <p className="cc-pane__text">House wallet: {devWallet}</p>}
          {exported && (
            <p className="cc-pane__text" style={{ wordBreak: "break-all", fontSize: 11 }}>
              {exported}
            </p>
          )}
          {view?.winner && (
            <p className="cc-over">
              {view.winner === "draw"
                ? "Draw"
                : (view.winner === "player" && view.role === "p1") || (view.winner === "cpu" && view.role === "p2")
                  ? "You win!"
                  : "Rival wins"}
            </p>
          )}
          {myTurn && <p className="cc-pane__text">Your turn — tap a piece, then a glow square.</p>}

          <div className="cc-how">
            <strong>What&apos;s new</strong>
            <ol>
              <li>Auto wallet on register</li>
              <li>SQLite + worker matchmaking</li>
              <li>vs PC = Computer house wallet</li>
              <li>Guests watch fog only</li>
            </ol>
          </div>
        </aside>

        <section className="cc-pane cc-pane--center" aria-label="Board">
          <span className="cc-pane__label">B · BOARD</span>
          <div className={`cc-board-wrap ${view && view.peekLeft > 0 ? "is-peeking" : ""}`}>
            <div className="cc-legend">
              <span>Gold = P1</span>
              <span>Gray = P2 / Computer</span>
              <span>Empty dark = empty or hidden</span>
              {view && view.peekLeft > 0 && (
                <span className="cc-legend__glow">Peek glow on middle rows</span>
              )}
            </div>
            <div
              className={`cc-board ${view && view.peekLeft > 0 ? "is-peeking" : ""}`}
              role="grid"
              aria-label="Live checkers board"
            >
              {Array.from({ length: ciphercheck.CELLS }, (_, i) => {
                const row = (i / ciphercheck.BOARD) | 0;
                const col = i % ciphercheck.BOARD;
                const dark = ciphercheck.isDark(row, col);
                const cell = view?.cells[i] ?? 0;
                const peekGlow =
                  !!view &&
                  view.peekLeft > 0 &&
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
                    disabled={!dark || !view || !!view.winner || phase !== "play" || busy}
                    onClick={() => void onCell(i)}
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

        <aside className="cc-pane cc-pane--right" aria-label="Chat">
          <span className="cc-pane__label">C · TABLE</span>
          <h2 className="cc-pane__title">Talk</h2>
          <div className="cc-chat">
            <div className="cc-chat__head">
              <strong>Messages</strong>
              <span>Open</span>
            </div>
            <ul className="cc-chat__list">
              {chat.length === 0 && <li className="cc-chat__msg is-sys">No messages yet.</li>}
              {chat.map((m) => (
                <li
                  key={m.id}
                  className={`cc-chat__msg ${m.channel === "whisper" ? "is-sealed" : ""}`}
                >
                  <span className="cc-chat__who">
                    {m.channel === "whisper" ? `${m.fromSeat} → ${m.toSeat} (secret)` : m.fromSeat}
                  </span>
                  {m.body}
                </li>
              ))}
            </ul>
            <div className="cc-chat__compose">
              <div className="cc-chat__row">
                <input
                  className="cc-chat__input"
                  value={draft}
                  disabled={phase !== "play"}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void onSend();
                  }}
                  placeholder="Say something…"
                  aria-label="Message"
                />
                <button type="button" className="cc-btn" disabled={phase !== "play"} onClick={() => void onSend()}>
                  Send
                </button>
              </div>
            </div>
          </div>
          <div className="cc-tips">
            <h2>Remember</h2>
            <ol>
              <li>Register → wallet on device</li>
              <li>vs Computer to practice &amp; win</li>
              <li>Find random for online PvP</li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
