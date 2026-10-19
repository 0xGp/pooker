"use client";

import "./paid.css";
import Link from "next/link";
import { useState } from "react";
import { pong, snake, sudoku, tetris } from "@skill-arena/engine";
import { GAME_LABEL, type ArenaGame } from "../../lib/scores";
import { formatEth, splitPool, type VaultView } from "../../lib/vault";
import { enterVault, requestTicket, type PaidTicket } from "../../lib/vault-api";
import { BlockfallGame } from "../blockfall/BlockfallGame";
import { CheckIcon, TrophyIcon } from "../icons";
import { PaddleGame } from "../paddle/PaddleGame";
import { SnakeGame } from "../snake/SnakeGame";
import { SudokuGame } from "../sudoku/SudokuGame";
import { WalletButton } from "../wallet/WalletButton";
import { useWallet } from "../wallet/WalletProvider";
import { Window } from "../Window";
import { useVaults } from "./useVaults";

const RUN_RULE: Record<ArenaGame, string> = {
  blockfall: `${tetris.RUN_TICKS / tetris.TICKS_PER_SECOND / 60} minutes, highest score wins.`,
  paddle: `${pong.RUN_TICKS / pong.TICKS_PER_SECOND / 60} minutes against the computer, most points wins.`,
  sudoku: `Up to ${sudoku.MAX_TICKS / sudoku.TICKS_PER_SECOND / 60} minutes. Faster solves score higher; wrong digits stay hidden until the end.`,
  snake: `Up to ${snake.MAX_TICKS / snake.TICKS_PER_SECOND / 60} minutes. Eat apples to grow and score; running into yourself ends the run.`,
};

function PaidGame({ game, ticket }: { game: ArenaGame; ticket: PaidTicket }) {
  switch (game) {
    case "blockfall":
      return <BlockfallGame paid={ticket} />;
    case "paddle":
      return <PaddleGame paid={ticket} />;
    case "sudoku":
      return <SudokuGame paid={ticket} />;
    case "snake":
      return <SnakeGame paid={ticket} />;
    default: {
      const exhaustive: never = game;
      throw new Error(`unknown game ${String(exhaustive)}`);
    }
  }
}

type Step = "connect" | "sign-in" | "pay" | "play" | "done";

function currentStep(address: string | null, signedIn: boolean, vault: VaultView | undefined): Step {
  if (!address) return "connect";
  if (!signedIn) return "sign-in";
  if (!vault?.you?.entered) return "pay";
  if (vault.you.played) return "done";
  return "play";
}

const STEPS: { id: Exclude<Step, "done">; label: string }[] = [
  { id: "connect", label: "Connect a wallet" },
  { id: "sign-in", label: "Sign in (free signature)" },
  { id: "pay", label: "Pay today's entry" },
  { id: "play", label: "Play your ranked run" },
];

/** Walks a player from wallet to ranked run for one game's daily vault. */
export function PaidGate({ game }: { game: ArenaGame }) {
  const wallet = useWallet();
  const { data, error, reload } = useVaults();
  const [ticket, setTicket] = useState<PaidTicket | null>(null);
  const [busy, setBusy] = useState<"pay" | "play" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (ticket) return <PaidGame game={game} ticket={ticket} />;

  const title = `${GAME_LABEL[game]}: daily vault`;
  if (!wallet.config || (data && !data.configured)) {
    return (
      <div className="paid-gate">
        <Window title={title} icon={<TrophyIcon size={16} />} headingLevel={1}>
          <p>Paid vaults are switched off on this server. Free play still works.</p>
          <Link href={`/play/${game}`} className="btn btn--primary">
            Play free
          </Link>
        </Window>
      </div>
    );
  }

  const vault = data?.configured ? data.vaults.find((v) => v.game === game && v.day === data.today) : undefined;
  const step = currentStep(wallet.address, wallet.signedIn, vault);
  const stepIndex = step === "done" ? STEPS.length : STEPS.findIndex((s) => s.id === step);
  const fee = vault ? BigInt(vault.entryFee) : 0n;
  const pool = vault ? BigInt(vault.pool) : 0n;
  const firstPrize = vault ? splitPool(pool, vault.feeBps, Math.min(vault.entries, 3)).prizes[0] : 0n;

  const pay = async () => {
    if (!vault || !wallet.publicClient || !wallet.config) return;
    setBusy("pay");
    setActionError(null);
    try {
      const client = await wallet.walletClient();
      const result = await enterVault(wallet.publicClient, client, wallet.config.vault, game, fee);
      if (!result.ok) setActionError(result.error);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message.split("\n")[0]! : "Payment failed.");
    } finally {
      setBusy(null);
    }
  };

  const play = async () => {
    setBusy("play");
    setActionError(null);
    const result = await requestTicket(game);
    setBusy(null);
    if (result.ok) setTicket(result.value);
    else {
      setActionError(result.error);
      await reload();
    }
  };

  return (
    <div className="paid-gate">
      <Window
        title={title}
        icon={<TrophyIcon size={16} />}
        headingLevel={1}
        statusbar={
          <>
            <span>{wallet.config.chain.name} · test ETH has no real value</span>
            <Link href="/vaults">All vaults</Link>
          </>
        }
      >
        {error && (
          <p className="paid-gate__error" role="alert">
            {error}
          </p>
        )}
        {!data ? (
          <p className="muted">Loading today&apos;s vault…</p>
        ) : (
          <dl className="vault-stats">
            <div>
              <dt>Entry</dt>
              <dd className="money">{formatEth(fee)} test ETH</dd>
            </div>
            <div>
              <dt>Pool</dt>
              <dd className="money">{formatEth(pool)} test ETH</dd>
            </div>
            <div>
              <dt>Entrants</dt>
              <dd>{vault?.entries ?? 0}</dd>
            </div>
            <div>
              <dt>1st place now</dt>
              <dd className="money">{formatEth(firstPrize)} test ETH</dd>
            </div>
          </dl>
        )}

        <ul className="paid-rules">
          <li>Everyone in today&apos;s vault plays the same secret seed. It is published after the day ends.</li>
          <li>One ranked run per wallet per day. No pause and no retry, so start when you are ready.</li>
          <li>{RUN_RULE[game]}</li>
          <li>
            After the day ends (00:00 UTC) the top three split the pool 60/25/15 after a {(vault?.feeBps ?? 700) / 100}% platform fee.
            With fewer than two entrants, everyone can take a full refund.
          </li>
        </ul>

        <ol className="paid-steps">
          {STEPS.map((s, i) => (
            <li key={s.id} className={i < stepIndex ? "is-done" : i === stepIndex ? "is-current" : undefined}>
              <span className="paid-steps__mark" aria-hidden="true">
                {i < stepIndex ? <CheckIcon /> : i + 1}
              </span>
              <span>{s.label}</span>
              {i < stepIndex && <span className="sr-only"> (done)</span>}
            </li>
          ))}
        </ol>

        <div className="paid-gate__action">
          {(step === "connect" || step === "sign-in") && (
            <div className="paid-gate__wallet">
              <WalletButton />
            </div>
          )}
          {step === "pay" && vault && fee === 0n && <p>This vault is closed today. Free play is still open.</p>}
          {step === "pay" && !(vault && fee === 0n) && (
            <button type="button" className="btn btn--primary btn--big" disabled={!vault || busy !== null} onClick={() => void pay()}>
              {busy === "pay" ? "Confirm in your wallet…" : `Pay ${formatEth(fee)} test ETH and enter`}
            </button>
          )}
          {step === "play" && (
            <button type="button" className="btn btn--primary btn--big" disabled={busy !== null} onClick={() => void play()}>
              {busy === "play" ? "Getting your seed…" : "Start ranked run"}
            </button>
          )}
          {step === "done" && (
            <p>
              You used today&apos;s ranked run
              {vault?.you?.score !== null && vault?.you?.score !== undefined ? ` and scored ${vault.you.score.toLocaleString()}` : ""}. Come back
              tomorrow, or <Link href={`/play/${game}`}>keep practicing in free play</Link>.
            </p>
          )}
          {actionError && (
            <p className="paid-gate__error" role="alert">
              {actionError}
            </p>
          )}
        </div>
      </Window>
    </div>
  );
}
