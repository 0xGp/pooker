"use client";

import "./cipherword.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { cipherword } from "@skill-arena/engine";
import { CipherwordAudio } from "../../lib/cipherword-audio";
import { useSound } from "../SoundProvider";
import { DocHuntGraph } from "./DocHuntGraph";

const ROWS_KEYS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

type Stage = "intro" | "lobby" | "play" | "result";

const STAKES = [
  { chips: 10, label: "Warm-up" },
  { chips: 25, label: "Standard" },
  { chips: 50, label: "High table" },
] as const;

const RIVALS: readonly {
  handle: string;
  rating: number;
  last: string;
  chips: number;
  isYou?: boolean;
}[] = [
  { handle: "veil_ops", rating: 1340, last: "2/6", chips: 50 },
  { handle: "allow_me", rating: 1288, last: "3/6", chips: 25 },
  { handle: "rand_kid", rating: 1210, last: "4/6", chips: 25 },
  { handle: "you", rating: 1180, last: "—", chips: 0, isYou: true },
];

const LEARN_LINKS = [
  { href: "https://docs.zama.org/protocol", label: "Protocol docs" },
  { href: "https://www.zama.org/developer-hub", label: "Developer Hub" },
  { href: "https://github.com/zama-ai/awesome-zama", label: "awesome-zama" },
] as const;

export function CipherwordGame() {
  const { muted, toggleMuted } = useSound();
  const audioRef = useRef<CipherwordAudio | null>(null);
  if (!audioRef.current) audioRef.current = new CipherwordAudio();
  const audio = audioRef.current;

  const [stage, setStage] = useState<Stage>("intro");
  const [musicOn, setMusicOn] = useState(true);
  const [track, setTrack] = useState<cipherword.TrackId>("easy");
  const [stake, setStake] = useState<(typeof STAKES)[number]["chips"]>(25);
  const [bank, setBank] = useState(200);
  const [match, setMatch] = useState(() => cipherword.CipherwordMatch.start(undefined, "easy"));
  const [tick, setTick] = useState(0);
  const [current, setCurrent] = useState("");
  const [log, setLog] = useState("");
  const [flipRow, setFlipRow] = useState(-1);
  const [potWin, setPotWin] = useState(0);
  const [activeNode, setActiveNode] = useState<string | null>("protocol");
  const [nodeBlurb, setNodeBlurb] = useState<{ title: string; text: string; url: string } | null>(null);

  const state = useMemo(() => {
    void tick;
    return match.state;
  }, [match, tick]);

  useEffect(() => {
    audio.setMuted(muted);
  }, [audio, muted]);

  useEffect(() => () => audio.dispose(), [audio]);

  const keyColors = useMemo(() => {
    const map: Record<string, "green" | "yellow" | "gray"> = {};
    for (const row of state.rows) {
      for (let i = 0; i < row.word.length; i++) {
        const ch = row.word[i]!;
        const t = row.tiles[i]!;
        const prev = map[ch];
        if (t === "green" || (t === "yellow" && prev !== "green") || (!prev && t === "gray")) {
          if (prev === "green") continue;
          if (prev === "yellow" && t === "gray") continue;
          map[ch] = t;
        }
      }
    }
    return map;
  }, [state.rows]);

  const unlockAudio = () => {
    audio.unlock();
    audio.setMuted(muted);
    audio.setMusic(musicOn);
    if (!muted && musicOn) audio.startMusic();
  };

  const goLobby = () => {
    unlockAudio();
    audio.tap();
    setStage("lobby");
  };

  const enterRound = () => {
    if (bank < stake) {
      setLog("Not enough practice chips — lower the stake.");
      return;
    }
    unlockAudio();
    audio.chip();
    setBank((b) => b - stake);
    setMatch(cipherword.CipherwordMatch.start(undefined, track));
    setCurrent("");
    setTick(0);
    setFlipRow(-1);
    setPotWin(0);
    setActiveNode("protocol");
    setNodeBlurb({
      title: "Protocol",
      text: "Start here — connect glowing nodes on the doc graph. Hunting is free; guesses only confirm.",
      url: "https://docs.zama.org/protocol",
    });
    setLog(`${cipherword.trackMeta(track).label} · hunt the docs graph, then guess. Pot ${stake * 2}.`);
    setStage("play");
  };

  const onGraphSelect = (id: string) => {
    if (state.phase !== "play") return;
    try {
      const opened = match.connectNode(id);
      setActiveNode(id);
      setNodeBlurb({ title: opened.label, text: opened.blurb, url: opened.url });
      setTick((t) => t + 1);
      audio.hint();
      setLog(`Connected “${opened.label}” — read the clue, then type a guess when ready.`);
    } catch (err) {
      setLog(err instanceof Error ? err.message : "Cannot connect");
    }
  };

  const restartPlay = () => {
    if (bank < stake) {
      setStage("lobby");
      setLog("Top up by winning a round, or pick a smaller stake.");
      return;
    }
    enterRound();
  };

  const submit = () => {
    if (state.phase !== "play") return;
    try {
      const row = match.submit(current);
      setCurrent("");
      setTick((t) => t + 1);
      setFlipRow(match.state.rows.length - 1);
      row.tiles.forEach((tile, i) => {
        window.setTimeout(() => audio.reveal(tile), 80 + i * 90);
      });
      const next = match.state;
      if (next.phase === "won") {
        const payout = stake * 2;
        setPotWin(payout);
        setBank((b) => b + payout);
        window.setTimeout(() => {
          audio.win();
          setStage("result");
        }, 550);
        setLog(`Cracked · ${next.concept}`);
      } else if (next.phase === "lost") {
        window.setTimeout(() => {
          audio.lose();
          setStage("result");
        }, 550);
        setLog("Burned. Word stays sealed — rivals keep climbing.");
      } else {
        setLog(`${next.guessesLeft} left · ${next.hintsLeft} allows · pot ${stake * 2}`);
      }
    } catch (err) {
      setLog(err instanceof Error ? err.message : "Invalid guess");
    }
  };

  const spendAllow = () => {
    if (state.phase !== "play") return;
    try {
      const hint = match.allowHint();
      setTick((t) => t + 1);
      audio.hint();
      setLog(`ALLOW[${hint.index + 1}] · ${hint.text}`);
    } catch (err) {
      setLog(err instanceof Error ? err.message : "No hints left");
    }
  };

  const onKey = (key: string) => {
    if (stage !== "play" || state.phase !== "play") return;
    if (key === "ENTER") {
      submit();
      return;
    }
    if (key === "DEL") {
      setCurrent((c) => c.slice(0, -1));
      audio.type();
      return;
    }
    if (/^[A-Z]$/.test(key) && current.length < cipherword.WORD_LEN) {
      setCurrent((c) => c + key);
      audio.type();
    }
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (stage !== "play") return;
      if (e.key === "Enter") onKey("ENTER");
      else if (e.key === "Backspace") onKey("DEL");
      else if (/^[a-zA-Z]$/.test(e.key)) onKey(e.key.toUpperCase());
    };
    window.addEventListener("keydown", onDown);
    return () => window.removeEventListener("keydown", onDown);
  });

  const toggleMusic = () => {
    const next = !musicOn;
    setMusicOn(next);
    audio.unlock();
    audio.setMusic(next);
    if (next && !muted) audio.startMusic();
  };

  const emptyRows = Math.max(0, cipherword.MAX_GUESSES - state.rows.length - (state.phase === "play" && stage === "play" ? 1 : 0));
  const guessesUsed = state.rows.length;

  return (
    <div className="cw">
      <div className="cw-top">
        <span className="cw-top__brand">CIPHERWORD</span>
        <div className="cw-top__actions">
          <button
            type="button"
            className="cw-icon-btn"
            aria-pressed={!musicOn}
            title={musicOn ? "Music on" : "Music off"}
            onClick={toggleMusic}
          >
            {musicOn ? "Music" : "Music off"}
          </button>
          <button
            type="button"
            className="cw-icon-btn"
            aria-pressed={muted}
            title={muted ? "Sound off" : "Sound on"}
            onClick={() => {
              toggleMuted();
              audio.unlock();
            }}
          >
            {muted ? "SFX off" : "SFX"}
          </button>
        </div>
      </div>

      {stage === "intro" && (
        <section className="cw-stage" aria-label="How to play">
          <h1 className="cw-hero-title">Cipherword</h1>
          <p className="cw-hero-lead">
            Hunt a sealed Zama word by <strong>connecting a docs graph</strong> — not by grinding blind guesses.
            Clues come from Protocol + Developer Hub research; tiles only confirm.
          </p>
          <div className="cw-howto">
            <div className="cw-howto__step">
              <span className="cw-howto__num">1</span>
              <div>
                <h3>Walk the doc graph (free)</h3>
                <p>
                  Protocol and Dev Hub start open. Click glowing neighbours to connect ideas → doc detail → the
                  mystery word node. Each node shows a Zama-docs clue. Connecting costs nothing.
                </p>
              </div>
            </div>
            <div className="cw-howto__step">
              <span className="cw-howto__num">2</span>
              <div>
                <h3>Read the clue → name the 5-letter word</h3>
                <p>
                  Example path: Hub → Shield flow → “synonym for covering” → try <strong>CLOAK</strong>. Or: ACL →
                  permission grant → <strong>ALLOW</strong>. The graph points; you type the word.
                </p>
              </div>
            </div>
            <div className="cw-howto__step">
              <span className="cw-howto__num">3</span>
              <div>
                <h3>Guess only to confirm</h3>
                <p>
                  Green / yellow / gray still work like Wordle — but you should already be close from the graph.
                  Optional <strong>FHE.allow</strong> auto-opens the next node if you want a shortcut.
                </p>
                <div className="cw-sample" aria-hidden>
                  <div className="cw-tile is-green">C</div>
                  <div className="cw-tile is-yellow">L</div>
                  <div className="cw-tile is-gray">O</div>
                  <div className="cw-tile is-gray">A</div>
                  <div className="cw-tile is-gray">K</div>
                </div>
              </div>
            </div>
            <div className="cw-howto__step">
              <span className="cw-howto__num">4</span>
              <div>
                <h3>Stake chips · climb tracks</h3>
                <p>Practice buy-in optional. Easy→Advanced changes the research bank. Not real money.</p>
              </div>
            </div>
          </div>
          <div className="cw-cta-row">
            <button type="button" className="cw-btn" onClick={goLobby}>
              Turn on sound &amp; play
            </button>
            <button
              type="button"
              className="cw-btn cw-btn--ghost"
              onClick={() => {
                setMusicOn(false);
                audio.setMusic(false);
                goLobby();
              }}
            >
              Quiet mode
            </button>
          </div>
        </section>
      )}

      {stage === "lobby" && (
        <section className="cw-stage" aria-label="Round desk">
          <div className="cw-desk">
            <div className="cw-panel">
              <h2>Round desk</h2>
              <p>Choose stake and academy track. Same sealed word rules — harder tracks, fewer allows.</p>
              <div className="cw-wallet">
                <span>Practice bank</span>
                <span>{bank} chips</span>
              </div>
              <div className="cw-stakes" role="group" aria-label="Stake">
                {STAKES.map((s) => (
                  <button
                    key={s.chips}
                    type="button"
                    className={`cw-stake ${stake === s.chips ? "is-on" : ""}`}
                    onClick={() => {
                      setStake(s.chips);
                      audio.chip();
                    }}
                  >
                    <span className="cw-stake__amt">{s.chips}</span>
                    <span className="cw-stake__lbl">{s.label}</span>
                  </button>
                ))}
              </div>
              <div className="cw-tracks" role="tablist" aria-label="Difficulty">
                {cipherword.TRACKS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={track === t.id}
                    className={`cw-track ${track === t.id ? "is-on" : ""}`}
                    onClick={() => {
                      setTrack(t.id);
                      audio.tap();
                    }}
                  >
                    {t.id}
                  </button>
                ))}
              </div>
              <p className="cw-track-note">{cipherword.trackMeta(track).tagline}</p>
              <button type="button" className="cw-btn cw-btn--blue" onClick={enterRound}>
                Lock stake · start round
              </button>
              <p className="cw-notice">
                Social table is a local mock for UX. Onchain ERC-7984 pots come after Sepolia wire-up. Not real money.
              </p>
            </div>
            <div className="cw-panel">
              <h2>Tonight&apos;s table</h2>
              <p>Handles jockey for the sealed word. You join when the stake locks.</p>
              <ul className="cw-rivals">
                {RIVALS.map((r, i) => (
                  <li key={r.handle} className="cw-rival">
                    <span
                      className={`cw-rival__rank ${i === 0 ? "is-gold" : i === 1 ? "is-silver" : i === 2 ? "is-bronze" : ""}`}
                    >
                      {i + 1}
                    </span>
                    <div>
                      <div className="cw-rival__name">{r.isYou ? "You" : r.handle}</div>
                      <div className="cw-rival__meta">
                        {r.rating} · last {r.last}
                      </div>
                    </div>
                    <span className="cw-rival__chips">{r.isYou ? `${stake}` : r.chips} ch</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {stage === "play" && (
        <section className="cw-stage" aria-label="Live round">
          <div className="cw-play-meta">
            <span>
              Pot <strong>{stake * 2}</strong>
            </span>
            <span>
              Track <strong>{track}</strong>
            </span>
            <span>
              Allows <strong>
                {state.hintsLeft}/{state.hintBudget}
              </strong>
            </span>
            <span>
              Bank <strong>{bank}</strong>
            </span>
          </div>
          <p className="cw-coach">
            Hunt first: connect glowing graph nodes (free). When the clue clicks, type the 5-letter word.{" "}
            <strong>FHE.allow</strong> is an optional shortcut that opens the next node.
          </p>

          <DocHuntGraph
            nodes={state.graph.nodes}
            edges={state.graph.edges}
            openCount={state.graph.openCount}
            total={state.graph.total}
            activeId={activeNode}
            onSelect={onGraphSelect}
          />

          {nodeBlurb && (
            <div className="cw-graph-blurb" role="status">
              <p className="cw-graph-blurb__title">{nodeBlurb.title}</p>
              <p style={{ margin: "0 0 8px" }}>{nodeBlurb.text}</p>
              <a href={nodeBlurb.url} target="_blank" rel="noreferrer">
                Open this Zama doc →
              </a>
            </div>
          )}

          <div className="cw-board" role="group" aria-label="Wordle board">
            {state.rows.map((row, ri) => (
              <div key={ri} className="cw-row">
                {row.word.split("").map((ch, i) => (
                  <div
                    key={i}
                    className={`cw-tile is-${row.tiles[i]} ${flipRow === ri ? "is-flip" : ""}`}
                    style={flipRow === ri ? { animationDelay: `${i * 90}ms` } : undefined}
                  >
                    {ch}
                  </div>
                ))}
              </div>
            ))}
            {state.phase === "play" && (
              <div className="cw-row" aria-label="Current guess">
                {Array.from({ length: cipherword.WORD_LEN }, (_, i) => (
                  <div key={i} className={`cw-tile ${current[i] ? "is-filled" : ""}`}>
                    {current[i] ?? ""}
                  </div>
                ))}
              </div>
            )}
            {Array.from({ length: emptyRows }, (_, i) => (
              <div key={`e-${i}`} className="cw-row" aria-hidden>
                {Array.from({ length: cipherword.WORD_LEN }, (_, j) => (
                  <div key={j} className="cw-tile" />
                ))}
              </div>
            ))}
          </div>

          <p className="cw-log" role="status">
            {log}
          </p>

          {state.revealedHints.length > 0 && (
            <ol className="cw-hints">
              {state.revealedHints.map((h, i) => (
                <li key={i}>
                  <span className="cw-hints__idx">allow[{i}]</span> {h}
                </li>
              ))}
            </ol>
          )}

          <div className="cw-keyboard">
            {ROWS_KEYS.map((row, idx) => (
              <div key={row} className="cw-keyrow">
                {idx === 2 && (
                  <button type="button" className="cw-key is-wide" disabled={state.phase !== "play"} onClick={() => onKey("ENTER")}>
                    ENTER
                  </button>
                )}
                {row.split("").map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    className={`cw-key ${keyColors[ch] ? `is-${keyColors[ch]}` : ""}`}
                    disabled={state.phase !== "play"}
                    onClick={() => onKey(ch)}
                  >
                    {ch}
                  </button>
                ))}
                {idx === 2 && (
                  <button type="button" className="cw-key is-wide" disabled={state.phase !== "play"} onClick={() => onKey("DEL")}>
                    DEL
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="cw-actions">
            <button
              type="button"
              className="cw-btn cw-btn--allow"
              disabled={state.phase !== "play" || state.hintsLeft <= 0}
              onClick={spendAllow}
            >
              FHE.allow hint
            </button>
            <button type="button" className="cw-btn cw-btn--ghost" disabled={state.phase !== "play"} onClick={submit}>
              Submit
            </button>
            <button type="button" className="cw-btn cw-btn--ghost" onClick={() => setStage("lobby")}>
              Leave table
            </button>
          </div>
        </section>
      )}

      {stage === "result" && (
        <section className="cw-stage cw-result" aria-label="Round result">
          <h2>{state.phase === "won" ? "You cracked it" : "Round burned"}</h2>
          <p className="cw-hero-lead" style={{ margin: "0 auto" }}>
            {state.phase === "won"
              ? "Word unsealed — match it to the Zama meaning below."
              : "Here’s the word you were hunting, with its Zama meaning."}
          </p>
          {state.answer && (
            <div className="cw-reveal" aria-label="Answer and meaning">
              <div className="cw-reveal__word" aria-label={`Answer ${state.answer}`}>
                {state.answer.split("").map((ch, i) => (
                  <span key={i} className="cw-tile is-green">
                    {ch}
                  </span>
                ))}
              </div>
              <p className="cw-reveal__label">means</p>
              <p className="cw-reveal__meaning">{state.meaning ?? state.concept}</p>
            </div>
          )}
          <div className="cw-result__stat">
            <span>
              Guesses<em>{guessesUsed}/6</em>
            </span>
            <span>
              Pot<em>{state.phase === "won" ? `+${potWin}` : `−${stake}`}</em>
            </span>
            <span>
              Bank<em>{bank}</em>
            </span>
          </div>
          <div className="cw-podium" aria-label="Mock standings">
            <div className="cw-podium__slot">
              <strong>2 · allow_me</strong>
              3/6
            </div>
            <div className={`cw-podium__slot ${state.phase === "won" ? "is-you" : ""}`}>
              <strong>1 · {state.phase === "won" ? "You" : "veil_ops"}</strong>
              {state.phase === "won" ? `${guessesUsed}/6` : "2/6"}
            </div>
            <div className={`cw-podium__slot ${state.phase !== "won" ? "is-you" : ""}`}>
              <strong>3 · {state.phase === "won" ? "rand_kid" : "You"}</strong>
              {state.phase === "won" ? "4/6" : "X/6"}
            </div>
          </div>
          <div className="cw-cta-row" style={{ justifyContent: "center" }}>
            <button type="button" className="cw-btn" onClick={restartPlay}>
              Rematch · same stake
            </button>
            <button type="button" className="cw-btn cw-btn--ghost" onClick={() => setStage("lobby")}>
              Change stake
            </button>
            {state.learnUrl && (
              <a className="cw-btn cw-btn--blue" href={state.learnUrl} target="_blank" rel="noreferrer">
                Open lesson
              </a>
            )}
          </div>
          <aside className="cw-learn">
            <h2>Keep learning Zama</h2>
            <p>Entertainment first — then the Protocol path: Hub apps → Solidity FHE → confidential finance.</p>
            <ul>
              {LEARN_LINKS.map((l) => (
                <li key={l.href}>
                  <a href={l.href} target="_blank" rel="noreferrer">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </aside>
          <p className="cw-fhe">
            Litmus: if the explorer showed the answer, this round would not exist. Practice chips are local UX —
            confidential pots come with ERC-7984 on Sepolia.
          </p>
        </section>
      )}
    </div>
  );
}
