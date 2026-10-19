"use client";

import Link from "next/link";
import { CheckIcon, CrossIcon } from "../icons";

export interface PaidResultProps {
  readonly title: string;
  readonly score: number;
  readonly detail: string;
  readonly verdict: "checking" | "verified" | "rejected";
  readonly reason: string | null;
  readonly rank: number | null;
  readonly hash: string;
}

/** End-of-run dialog for a ranked vault run. The run is already final; there is no retry. */
export function PaidResult({ title, score, detail, verdict, reason, rank, hash }: PaidResultProps) {
  return (
    <div className="dialog dialog--result" role="dialog" aria-labelledby="dlg-paid-result">
      <div className="win__title">
        <h2 id="dlg-paid-result">{title}</h2>
      </div>
      <div className="dialog__body">
        <p className="result__score pixel" aria-label={`Score ${score}`}>
          {score.toLocaleString()}
        </p>
        <p className="muted">{detail}</p>
        {verdict === "checking" && (
          <p className="verdict" data-testid="replay-verdict">
            Checking your ranked run on the server…
          </p>
        )}
        {verdict === "verified" && (
          <>
            <p className="verdict verdict--ok" data-testid="replay-verdict">
              <CheckIcon />
              Ranked run verified (state {hash})
            </p>
            <p>
              You are <strong>#{rank}</strong> in today&apos;s vault so far. The top three split it after the day ends.
            </p>
          </>
        )}
        {verdict === "rejected" && (
          <p className="verdict verdict--bad" data-testid="replay-verdict">
            <CrossIcon />
            Not ranked: {reason ?? "unknown"}
          </p>
        )}
        <Link href="/vaults" className="btn btn--primary">
          Back to vaults
        </Link>
      </div>
    </div>
  );
}
