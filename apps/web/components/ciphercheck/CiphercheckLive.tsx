"use client";

import "./ciphercheck.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ciphercheck } from "@skill-arena/engine";
import {
  cancelQueue,
  createMatch,
  exportKey,
  getView,
  joinMatch,
  joinQueue,
  listChat,
  loadDevice,
  peek,
  playMove,
  queueStake,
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

function seatLabel(side: "player" | "cpu"): string {
  return side === "player" ? "Gold (P1)" : "Gray (P2)";
}

function turnBanner(view: MatchView | null): { text: string; kind: "you" | "wait" | "watch" | "over" | "idle" } {
  if (!view) return { text: "Not in a match", kind: "idle" };
  if (view.winner) {
    const youWin =
      (view.winner === "player" && view.role === "p1") || (view.winner === "cpu" && view.role === "p2");
    return { text: youWin ? "Match over — you win" : view.winner === "draw" ? "Match over — draw" : "Match over — rival wins", kind: "over" };
  }
  if (view.role === "guest") {
    return { text: `Bird's eye — full board · ${seatLabel(view.turn)} to play`, kind: "watch" };
  }
  const side = mySide(view.role);
  if (side && view.turn === side) {
    return { text: "Your turn to play — tap a piece, then a glow square", kind: "you" };
  }
  return { text: `Waiting — ${seatLabel(view.turn)}'s turn`, kind: "wait" };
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
  const [joinId, setJoinId] = useState("");
  const [stakePick, setStakePick] = useState<"player" | "cpu">("player");
  const [stakeAmt, setStakeAmt] = useState(25);
  const [howOpen, setHowOpen] = useState(true);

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

  const startInvite = async () => {
    if (!device) return;
    setBusy(true);
    try {
      const m = await createMatch(device, "pvp");
      setMatchId(m.matchId);
      setSeatToken(m.seatToken);
      setBank(100);
      setSelected(null);
      setPhase("play");
      setLog(`Invite match ready. Share ID: ${m.matchId} — friend joins as Play, or Watch for bird's eye.`);
      sfx.play("start");
      await refresh(m.matchId, m.seatToken);
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Could not create invite");
    } finally {
      setBusy(false);
    }
  };

  const enterMatch = async (as: "p2" | "guest") => {
    if (!device) return;
    const id = joinId.trim();
    if (!id) {
      setLog("Paste a match ID first.");
      return;
    }
    setBusy(true);
    try {
      const j = await joinMatch(device, id, as);
      setMatchId(id);
      setSeatToken(j.seatToken);
      setBank(100);
      setSelected(null);
      setPhase("play");
      setLog(
        as === "guest"
          ? "Watch room on — both armies visible. Gallery chat is for watchers only (players can’t see it)."
          : "Joined as Gray. Fog is on — far Gold stays hidden.",
      );
      sfx.play("start");
      await refresh(id, j.seatToken);
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Join failed");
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
        const nextSide = mySide(next.role);
        const yours = nextSide && next.turn === nextSide;
        setLog(
          yours
            ? `Move ${next.moveN}. Your turn to play.`
            : `Move ${next.moveN}. Waiting — ${seatLabel(next.turn)}'s turn.`,
        );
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
      const channel = view?.role === "guest" ? "gallery" : "table";
      await sendChat(matchId, seatToken, channel, draft.trim());
      setDraft("");
      const c = await listChat(matchId, seatToken);
      setChat(c.messages);
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Chat failed");
    }
  };

  const onStake = async () => {
    if (!matchId || !seatToken || !view || view.role !== "guest") return;
    if (bank < stakeAmt) {
      setLog(`Need ${stakeAmt} coins to stake.`);
      return;
    }
    setBusy(true);
    try {
      await queueStake(matchId, seatToken, stakePick, stakeAmt);
      setBank((b) => b - stakeAmt);
      setLog(`Stake queued: ${stakeAmt} on ${seatLabel(stakePick)}.`);
      sfx.play("clear");
    } catch (e) {
      setLog(e instanceof Error ? e.message : "Stake failed");
    } finally {
      setBusy(false);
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
  const turn = turnBanner(view);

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
            {phase === "play" && view && (
              <div className={`cc-pill cc-pill--turn is-${turn.kind}`} aria-live="polite">
                <strong>{turn.kind === "you" ? "YOU" : turn.kind === "wait" ? "WAIT" : turn.kind === "watch" ? "WATCH" : turn.kind === "over" ? "DONE" : "—"}</strong>
                <span>{turn.kind === "you" ? "your turn" : turn.kind === "wait" ? seatLabel(view.turn) : turn.kind === "watch" ? seatLabel(view.turn) : "match"}</span>
              </div>
            )}
          </div>
          <button type="button" className="cc-btn" onClick={() => setHowOpen(true)}>
            How to play
          </button>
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

      {howOpen && (
        <div
          className="cc-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cc-how-title"
          onClick={() => setHowOpen(false)}
        >
          <div className="cc-modal__card" onClick={(e) => e.stopPropagation()}>
            <h2 id="cc-how-title" className="cc-modal__title">
              How to play Pooker
            </h2>
            <ol className="cc-modal__list">
              <li>
                <strong>Goal</strong> — capture or trap every Gray piece. Gold is P1; Gray is P2 / Computer.
              </li>
              <li>
                <strong>Move</strong> — tap your piece, then a glowing square. If you can jump, you must jump.
              </li>
              <li>
                <strong>Fog</strong> — far enemies stay hidden until you walk next to them.
              </li>
              <li>
                <strong>Peek</strong> — pay coins to see the middle rows for one turn (opponent gets a notify).
              </li>
              <li>
                <strong>Kings</strong> — reach the far row to crown; kings fly any distance on diagonals.
              </li>
              <li>
                <strong>Modes</strong> — vs Computer, Create invite / Join, Find random, or Watch (bird&apos;s eye:
                full board + gallery chat for watchers).
              </li>
            </ol>
            <button type="button" className="cc-btn cc-btn--spell" onClick={() => setHowOpen(false)}>
              Got it · play
            </button>
          </div>
        </div>
      )}

      <div className="cc-shell">
        <aside className="cc-pane cc-pane--left" aria-label="Play">
          <span className="cc-pane__label">A · LIVE</span>
          <h2 className="cc-pane__title">Match</h2>
          <p className="cc-pane__text">Register, then pick vs Computer, invite a friend, or find a rival.</p>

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
            <>
              <div className="cc-modes">
                <button type="button" className="cc-mode is-on" disabled={busy} onClick={() => void startCpu()}>
                  vs Computer
                </button>
                <button type="button" className="cc-mode" disabled={busy} onClick={() => void startInvite()}>
                  Create invite
                </button>
                <button type="button" className="cc-mode" disabled={busy} onClick={() => void startRandom()}>
                  Find random rival
                </button>
                <button type="button" className="cc-mode" disabled={busy} onClick={() => void onExport()}>
                  Export key
                </button>
              </div>
              <div className="cc-spell">
                <strong>Join / bird&apos;s eye</strong>
                <p>Paste a match ID. Play = Gray. Watch = both armies + gallery chat (players can’t see gallery).</p>
                <input
                  className="cc-chat__input"
                  value={joinId}
                  onChange={(e) => setJoinId(e.target.value)}
                  placeholder="Match ID"
                  aria-label="Match ID"
                />
                <div className="cc-modes">
                  <button type="button" className="cc-mode" disabled={busy} onClick={() => void enterMatch("p2")}>
                    Join play
                  </button>
                  <button type="button" className="cc-mode" disabled={busy} onClick={() => void enterMatch("guest")}>
                    Watch (bird&apos;s eye)
                  </button>
                </div>
              </div>
            </>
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
              {view.role === "guest" ? (
                <div className="cc-spell">
                  <strong>Stake (bird&apos;s eye)</strong>
                  <p>Both armies are visible. You cannot move or Peek — chat in the gallery room; stake from here.</p>
                  <div className="cc-chat__row" style={{ marginBottom: 8 }}>
                    <button
                      type="button"
                      className={`cc-mode ${stakePick === "player" ? "is-on" : ""}`}
                      disabled={busy || !!view.winner}
                      onClick={() => setStakePick("player")}
                    >
                      Gold
                    </button>
                    <button
                      type="button"
                      className={`cc-mode ${stakePick === "cpu" ? "is-on" : ""}`}
                      disabled={busy || !!view.winner}
                      onClick={() => setStakePick("cpu")}
                    >
                      Gray
                    </button>
                  </div>
                  <div className="cc-chat__row" style={{ marginBottom: 8 }}>
                    {[10, 25, 50].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`cc-mode ${stakeAmt === n ? "is-on" : ""}`}
                        disabled={busy || !!view.winner}
                        onClick={() => setStakeAmt(n)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="cc-btn cc-btn--spell"
                    disabled={busy || !!view.winner || bank < stakeAmt}
                    onClick={() => void onStake()}
                  >
                    Stake {stakeAmt} on {seatLabel(stakePick)}
                  </button>
                </div>
              ) : (
                <div className="cc-spell">
                  <strong>Pay to Peek</strong>
                  <p>
                    {view.glimpseCost} coins → see the middle for one turn. Opponent gets a notify.
                  </p>
                  <button
                    type="button"
                    className="cc-btn cc-btn--spell"
                    disabled={busy || !!view.winner || view.peekLeft > 0 || bank < view.glimpseCost}
                    onClick={() => void onPeek()}
                  >
                    {view.peekLeft > 0 ? "Peek is on" : `Peek (−${view.glimpseCost})`}
                  </button>
                </div>
              )}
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
          {phase === "play" && (
            <p className={`cc-turn is-${turn.kind}`} role="status" aria-live="polite">
              {turn.text}
            </p>
          )}
          {view?.role === "guest" && (
            <p className="cc-pane__text">Bird&apos;s eye: both armies visible. Gallery chat is watchers-only.</p>
          )}
          {phase === "play" && matchId && (
            <p className="cc-pane__text" style={{ wordBreak: "break-all", fontSize: 11 }}>
              Match ID: {matchId}
            </p>
          )}

        </aside>

        <section className="cc-pane cc-pane--center" aria-label="Board">
          <span className="cc-pane__label">B · BOARD</span>
          <div className={`cc-board-wrap ${view && view.peekLeft > 0 ? "is-peeking" : ""}`}>
            {phase === "play" && (
              <div className={`cc-turn cc-turn--board is-${turn.kind}`} role="status" aria-live="polite">
                {turn.text}
              </div>
            )}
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
                    disabled={!dark || !view || !!view.winner || phase !== "play" || busy || !myTurn}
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
              <strong>{view?.role === "guest" ? "Gallery room" : "Messages"}</strong>
              <span>{view?.role === "guest" ? "Watchers only" : "Players"}</span>
            </div>
            <ul className="cc-chat__list">
              {chat.length === 0 && (
                <li className="cc-chat__msg is-sys">
                  {view?.role === "guest"
                    ? "Virtual room chat — other watchers can talk here. Players never see this."
                    : "No messages yet."}
                </li>
              )}
              {chat.map((m) => (
                <li
                  key={m.id}
                  className={`cc-chat__msg ${m.channel === "whisper" ? "is-sealed" : ""} ${m.channel === "gallery" ? "is-gallery" : ""}`}
                >
                  <span className="cc-chat__who">
                    {m.channel === "whisper"
                      ? `${m.fromSeat} → ${m.toSeat} (secret)`
                      : m.channel === "gallery"
                        ? `Watcher`
                        : m.fromSeat}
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
                  placeholder={view?.role === "guest" ? "Gallery chat (players can’t see)…" : "Say something…"}
                  aria-label="Message"
                />
                <button type="button" className="cc-btn" disabled={phase !== "play"} onClick={() => void onSend()}>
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
