"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchLeaderboard } from "../../lib/arena-api";
import { loadPlayerName } from "../../lib/local-scores";
import type { ScoreEntry } from "../../lib/scores";
import { Lcd } from "../Lcd";
import { ScoreTable } from "../ScoreTable";

export function BestToday() {
  const [best, setBest] = useState(0);
  useEffect(() => {
    const me = loadPlayerName();
    const request = me ? fetchLeaderboard("blockfall", "today", me) : fetchLeaderboard("blockfall", "today");
    void request.then((board) => setBest(board.yourBest ?? 0)).catch(() => setBest(0));
  }, []);
  return (
    <div>
      <span className="lcd__label">Your best today</span>
      <Lcd value={best} digits={7} label="Your best today" />
    </div>
  );
}

export function TodayTopScores() {
  const [state, setState] = useState<{ scores: readonly ScoreEntry[]; me: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const me = loadPlayerName();
    void fetchLeaderboard("blockfall", "today")
      .then((board) => setState({ scores: board.scores, me }))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load scores."));
  }, []);

  if (error) return <p className="empty">{error}</p>;
  if (!state) return <p className="empty">Loading scores…</p>;
  if (state.scores.length === 0) {
    return (
      <p className="empty">
        No scores on today&apos;s challenge yet. <Link href="/play/blockfall">Play it first</Link>.
      </p>
    );
  }
  return <ScoreTable scores={state.scores.slice(0, 6)} me={state.me} compact caption="Today's top Blockfall scores" />;
}
