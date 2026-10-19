"use client";

import "./paid.css";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { GAME_LABEL, STAT_LABEL, type ArenaGame } from "../../lib/scores";
import { ARENA_GAMES, MIN_ENTRIES, PAYOUT_SPLIT, dayLabel, formatEth, shortAddress, splitPool, type PaidRunEntry, type VaultView } from "../../lib/vault";
import { claimPrize, fetchVaultRuns, refundEntry } from "../../lib/vault-api";
import { BlockfallIcon, PaddleIcon, SnakeIcon, SudokuIcon, TrophyIcon } from "../icons";
import { useWallet } from "../wallet/WalletProvider";
import { Window } from "../Window";
import { useVaults } from "./useVaults";

const PLACE = ["1st", "2nd", "3rd"] as const;

function GameIcon({ game, size }: { game: ArenaGame; size: number }) {
  switch (game) {
    case "blockfall":
      return <BlockfallIcon size={size} />;
    case "paddle":
      return <PaddleIcon size={size} />;
    case "sudoku":
      return <SudokuIcon size={size} />;
    case "snake":
      return <SnakeIcon size={size} />;
    default: {
      const exhaustive: never = game;
      throw new Error(`unknown game ${String(exhaustive)}`);
    }
  }
}

function sameWallet(a: string | null, b: string): boolean {
  return a !== null && a.toLowerCase() === b.toLowerCase();
}

function timeLabel(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(11, 16) + " UTC";
}

/** One-line state of a finished vault. */
function statusText(v: VaultView, chainTime: number): string {
  switch (v.status) {
    case "open":
      return v.entries < MIN_ENTRIES ? "Too few entrants, awaiting refund" : "Day over, results pending";
    case "results":
      if (v.winners.length > 0 && v.winners.every((w) => w.claimed)) return "All prizes claimed";
      return chainTime < v.claimsOpenAt ? `Results posted, claims open ${dayLabel(Math.floor(v.claimsOpenAt / 86_400))} ${timeLabel(v.claimsOpenAt)}` : "Claims open";
    case "cancelled":
      return "Cancelled, refunds open";
    default: {
      const exhaustive: never = v.status;
      throw new Error(`unknown status ${String(exhaustive)}`);
    }
  }
}

function Standings({ game, day, me }: { game: ArenaGame; day: number; me: string | null }) {
  const [state, setState] = useState<{ runs: PaidRunEntry[]; seed: string | null } | string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchVaultRuns(game, day).then((r) => {
      if (!cancelled) setState(r.ok ? r.value : r.error);
    });
    return () => {
      cancelled = true;
    };
  }, [game, day]);
  if (state === null) return <p className="muted vault-standings__note">Loading standings…</p>;
  if (typeof state === "string") return <p className="paid-gate__error vault-standings__note">{state}</p>;
  return (
    <div className="vault-standings">
      {state.runs.length === 0 ? (
        <p className="muted vault-standings__note">No verified ranked runs yet.</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <caption className="sr-only">
              {GAME_LABEL[game]} vault standings, {dayLabel(day)}
            </caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Wallet</th>
                <th scope="col" className="num">
                  Score
                </th>
                <th scope="col" className="num">
                  {STAT_LABEL[game]}
                </th>
              </tr>
            </thead>
            <tbody>
              {state.runs.map((r, i) => (
                <tr key={`${r.wallet}-${i}`} className={sameWallet(me, r.wallet) ? "is-me" : undefined}>
                  <td>
                    <span className="rank">
                      <span className={i < 3 ? `medal medal--${i + 1}` : "medal medal--none"} aria-hidden="true" />
                      {i + 1}
                    </span>
                  </td>
                  <td>
                    <code>{shortAddress(r.wallet)}</code>
                    {sameWallet(me, r.wallet) && " (you)"}
                  </td>
                  <td className="num score">{r.score.toLocaleString()}</td>
                  <td className="num">{r.stat}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {state.seed && (
        <p className="muted vault-standings__note">
          Published seed: <code className="vault-seed">{state.seed}</code>
        </p>
      )}
    </div>
  );
}

function TodayCard({ v, me, signedIn }: { v: VaultView; me: string | null; signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const pool = BigInt(v.pool);
  const prizes = splitPool(pool, v.feeBps, 3).prizes;
  const you = v.you;
  const closed = BigInt(v.entryFee) === 0n && !you?.entered;
  const action = closed
    ? "Closed today"
    : !signedIn
    ? "Enter vault"
    : !you?.entered
      ? `Enter for ${formatEth(v.entryFee)} test ETH`
      : you.played
        ? you.score !== null
          ? `Played · ${you.score.toLocaleString()} pts`
          : "Played"
        : "Play ranked run";
  return (
    <Window title={GAME_LABEL[v.game]} icon={<GameIcon game={v.game} size={16} />} id={`vault-${v.game}`} className="vault-card">
      <div className="vault-card__head">
        <GameIcon game={v.game} size={32} />
        <div>
          <p className="vault-card__pool money">{formatEth(pool)} test ETH</p>
          <p className="muted">
            {v.entries} {v.entries === 1 ? "entrant" : "entrants"} · entry {formatEth(v.entryFee)}
          </p>
        </div>
      </div>
      <ol className="vault-card__prizes" aria-label="Prizes if the day ended now">
        {prizes.map((p, i) => (
          <li key={PLACE[i]}>
            <span className={`medal medal--${i + 1}`} aria-hidden="true" />
            {PLACE[i]} · {(PAYOUT_SPLIT[i] ?? 0) / 100}% · <span className="money">{formatEth(p)}</span>
          </li>
        ))}
      </ol>
      {you?.entered && <p className="vault-card__you">You are in today&apos;s vault.</p>}
      <div className="vault-card__actions">
        {you?.played || closed ? (
          <span className="btn" aria-disabled="true">
            {action}
          </span>
        ) : (
          <Link href={`/play/${v.game}?mode=paid`} className="btn btn--primary">
            {action}
          </Link>
        )}
        <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          {open ? "Hide standings" : "Standings"}
        </button>
      </div>
      {open && <Standings game={v.game} day={v.day} me={me} />}
    </Window>
  );
}

export function VaultsView() {
  const wallet = useWallet();
  const { data, error, reload } = useVaults();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  if (!wallet.config || (data && !data.configured)) {
    return (
      <div className="vaults">
        <Window title="Daily vaults" icon={<TrophyIcon size={16} />} headingLevel={1}>
          <p>Paid vaults are switched off on this server. Every game is still open for free play.</p>
          <Link href="/" className="btn btn--primary">
            Back to the lobby
          </Link>
        </Window>
      </div>
    );
  }

  const me = wallet.signedIn ? wallet.address : null;
  const today = data?.configured ? data.vaults.filter((v) => v.day === data.today) : [];
  const past = data?.configured ? data.vaults.filter((v) => v.day < data.today).sort((a, b) => b.day - a.day || a.game.localeCompare(b.game)) : [];
  const chainTime = data?.configured ? data.chainTime : 0;

  const transact = async (key: string, run: () => ReturnType<typeof claimPrize>, done: string) => {
    if (!wallet.publicClient) return;
    setBusy(key);
    setNotice(null);
    try {
      const result = await run();
      setNotice(result.ok ? { kind: "ok", text: done } : { kind: "error", text: result.error });
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof Error ? e.message.split("\n")[0]! : "Transaction failed." });
    } finally {
      setBusy(null);
    }
    await reload();
  };

  const claim = (v: VaultView) =>
    transact(
      `claim-${v.game}-${v.day}`,
      async () => claimPrize(wallet.publicClient!, await wallet.walletClient(), wallet.config!.vault, v.game, v.day),
      `Prize claimed for ${GAME_LABEL[v.game]} on ${v.date}.`,
    );
  const refund = (v: VaultView) =>
    transact(
      `refund-${v.game}-${v.day}`,
      async () => refundEntry(wallet.publicClient!, await wallet.walletClient(), wallet.config!.vault, v.game, v.day),
      `Entry refunded for ${GAME_LABEL[v.game]} on ${v.date}.`,
    );

  return (
    <div className="vaults">
      <Window
        title="Daily vaults"
        icon={<TrophyIcon size={16} />}
        headingLevel={1}
        id="vaults-intro"
        statusbar={
          <>
            <span>{wallet.config.chain.name} · test ETH has no real value</span>
            <span>{data?.configured ? `Today ${dayLabel(data.today)} · closes 00:00 UTC` : "Loading…"}</span>
          </>
        }
      >
        <ul className="paid-rules">
          <li>Each game has one vault per day. Pay the entry once and you get one ranked run on that day&apos;s secret seed.</li>
          <li>
            When the day ends the top three scores split the pool {PAYOUT_SPLIT.map((s) => s / 100).join("/")} after a{" "}
            {(data?.configured ? data.feeBps : 700) / 100}% platform fee. Winners claim their own prize after a short challenge window.
          </li>
          <li>With fewer than {MIN_ENTRIES} entrants, or if results never arrive, every entrant can refund the full entry.</li>
          <li>Free play stays free and needs no wallet.</li>
        </ul>
        {error && (
          <p className="paid-gate__error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className={notice.kind === "ok" ? "vault-notice" : "paid-gate__error"} role={notice.kind === "ok" ? "status" : "alert"}>
            {notice.text}
          </p>
        )}
      </Window>

      <div className="vault-grid">
        {!data
          ? ARENA_GAMES.map((game) => (
              <Window key={game} title={GAME_LABEL[game]} icon={<GameIcon game={game} size={16} />} className="vault-card">
                <p className="muted">Loading…</p>
              </Window>
            ))
          : today.map((v) => <TodayCard key={v.game} v={v} me={me} signedIn={wallet.signedIn} />)}
      </div>

      <Window title="Past week" icon={<TrophyIcon size={16} />} id="vaults-past" flush>
        {past.length === 0 ? (
          <p className="empty">No finished vaults with entrants in the last week.</p>
        ) : (
          <div className="table-scroll">
            <table className="table vault-table">
              <caption className="sr-only">Finished vaults from the last seven days</caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Game</th>
                  <th scope="col" className="num">
                    Entrants
                  </th>
                  <th scope="col" className="num">
                    Pool
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">Winners</th>
                  <th scope="col">You</th>
                </tr>
              </thead>
              <tbody>
                {past.map((v) => {
                  const key = `${v.game}-${v.day}`;
                  const mine = v.winners.find((w) => sameWallet(me, w.wallet));
                  const canClaim = v.status === "results" && mine && !mine.claimed && chainTime >= v.claimsOpenAt;
                  const canRefund = v.status === "cancelled" && v.you?.entered && !v.you.refunded;
                  return (
                    <Fragment key={key}>
                      <tr className={mine ? "is-me" : undefined}>
                        <td className="vault-table__day">{v.date}</td>
                        <td>{GAME_LABEL[v.game]}</td>
                        <td className="num">{v.entries}</td>
                        <td className="num money">{formatEth(v.pool)}</td>
                        <td>{statusText(v, chainTime)}</td>
                        <td>
                          {v.winners.length === 0 ? (
                            <span className="muted">-</span>
                          ) : (
                            <ul className="vault-winners">
                              {v.winners.map((w) => (
                                <li key={w.place}>
                                  <span className={`medal medal--${w.place + 1}`} aria-hidden="true" />
                                  <code>{shortAddress(w.wallet)}</code> {formatEth(w.prize)}
                                  {w.claimed && <span className="muted"> · claimed</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td>
                          <div className="vault-table__you">
                            {canClaim && (
                              <button type="button" className="btn btn--primary" disabled={busy !== null} onClick={() => void claim(v)}>
                                {busy === `claim-${key}` ? "Claiming…" : `Claim ${formatEth(mine.prize)}`}
                              </button>
                            )}
                            {canRefund && (
                              <button type="button" className="btn btn--primary" disabled={busy !== null} onClick={() => void refund(v)}>
                                {busy === `refund-${key}` ? "Refunding…" : `Refund ${formatEth(v.entryFee)}`}
                              </button>
                            )}
                            {!canClaim && !canRefund && (
                              <span className="muted">
                                {mine?.claimed
                                  ? "Prize claimed"
                                  : mine
                                    ? `${PLACE[mine.place]} place`
                                    : v.you?.refunded
                                      ? "Refunded"
                                      : v.you?.entered
                                        ? v.you.score !== null
                                          ? `${v.you.score.toLocaleString()} pts`
                                          : "Entered"
                                        : "-"}
                              </span>
                            )}
                            <button type="button" className="btn vault-table__more" aria-expanded={expanded === key} onClick={() => setExpanded(expanded === key ? null : key)}>
                              {expanded === key ? "Hide" : "Standings"}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expanded === key && (
                        <tr className="vault-table__detail">
                          <td colSpan={7}>
                            <Standings game={v.game} day={v.day} me={me} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Window>
    </div>
  );
}
