"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchLeaderboard } from "../../lib/arena-api";
import { loadPlayerName } from "../../lib/local-scores";
import { GAME_LABEL, isArenaGame, STAT_LABEL, type ArenaGame, type BoardPeriod, type ScoreEntry } from "../../lib/scores";
import { BlockfallIcon } from "../icons";
import { ScoreTable } from "../ScoreTable";

const GAMES: { id: ArenaGame; label: string }[] = [
  { id: "blockfall", label: "Blockfall" },
  { id: "paddle", label: "Paddle Duel" },
  { id: "sudoku", label: "Sudoku" },
  { id: "snake", label: "Snake" },
];

const VIEWS: { id: BoardPeriod; label: string }[] = [
  { id: "today", label: "Today's challenge" },
  { id: "random", label: "Random seeds" },
  { id: "all", label: "All time" },
];

function gapMessage(rows: readonly ScoreEntry[], me: string): string | null {
  if (!me) return null;
  const idx = rows.findIndex((s) => s.name.toLowerCase() === me.toLowerCase());
  if (idx < 0) return null;
  const rank = idx + 1;
  if (rank === 1) return `You hold #1 with ${rows[0]!.score.toLocaleString()} points.`;
  const ahead = rows[idx - 1]!;
  const gap = ahead.score - rows[idx]!.score;
  const toMedal = rank > 3 ? ` The bronze square is ${(rows[2]!.score - rows[idx]!.score).toLocaleString()} points away.` : "";
  return `You are #${rank}, ${gap.toLocaleString()} points behind #${rank - 1}.${toMedal}`;
}

function gameFromLocation(): ArenaGame {
  const value = new URLSearchParams(window.location.search).get("game");
  return isArenaGame(value) ? value : "blockfall";
}

export function LeaderboardView() {
  const [game, setGame] = useState<ArenaGame>("blockfall");
  const [view, setView] = useState<BoardPeriod>("today");
  const [data, setData] = useState<{ scores: readonly ScoreEntry[]; me: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setGame(gameFromLocation()), []);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    void fetchLeaderboard(game, view)
      .then((board) => {
        if (!cancelled) setData({ scores: board.scores, me: loadPlayerName() });
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load the leaderboard.");
      });
    return () => {
      cancelled = true;
    };
  }, [game, view]);

  const rows = data?.scores ?? [];
  const gap = data ? gapMessage(rows, data.me) : null;
  const label = VIEWS.find((v) => v.id === view)?.label ?? "Scores";

  return (
    <section className="win" aria-labelledby="lb-title">
      <div className="win__title">
        <BlockfallIcon size={16} />
        <h1 id="lb-title">Leaderboard: {GAME_LABEL[game]}</h1>
      </div>
      <div className="lb-toolbar" role="group" aria-label="Game">
        {GAMES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={game === item.id}
            className={game === item.id ? "btn lb-tab is-active" : "btn lb-tab"}
            onClick={() => setGame(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="lb-toolbar" role="group" aria-label="Leaderboard period">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={view === v.id}
            className={view === v.id ? "btn lb-tab is-active" : "btn lb-tab"}
            onClick={() => setView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>
      {gap && (
        <p className="lb-gap" role="status">
          {gap}
        </p>
      )}
      <div className="win__body win__body--flush">
        {error ? (
          <p className="empty">{error}</p>
        ) : !data ? (
          <p className="empty">Loading scores…</p>
        ) : rows.length === 0 ? (
          <p className="empty">
            No verified scores here yet. <Link href={`/play/${game}`}>Play today&apos;s challenge</Link> and save your run.
          </p>
        ) : (
          <ScoreTable scores={rows} me={data.me} caption={`${GAME_LABEL[game]}, ${label}`} statLabel={STAT_LABEL[game]} />
        )}
      </div>
      <div className="win__statusbar">
        <span>Replay-checked by the server</span>
        <span>Free play · one board for everyone</span>
      </div>
    </section>
  );
}
