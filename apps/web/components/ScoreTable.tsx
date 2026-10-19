import { formatDay, type ScoreEntry } from "../lib/scores";

export interface ScoreTableProps {
  scores: readonly ScoreEntry[];
  me: string;
  compact?: boolean;
  caption: string;
  statLabel?: string;
}

function Medal({ rank }: { rank: number }) {
  const cls = rank <= 3 ? `medal medal--${rank}` : "medal medal--none";
  const label = rank === 1 ? "Gold" : rank === 2 ? "Silver" : rank === 3 ? "Bronze" : undefined;
  return <span className={cls} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}

export function ScoreTable({ scores, me, compact, caption, statLabel = "Lines" }: ScoreTableProps) {
  const myName = me.trim().toLowerCase();
  return (
    <div className="table-scroll">
    <table className="table">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Player</th>
          <th scope="col" className="num">
            Score
          </th>
          {!compact && (
            <>
              <th scope="col" className="num">
                {statLabel}
              </th>
              <th scope="col" className="col-optional">Day</th>
              <th scope="col">Seed</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {scores.map((s, i) => {
          const isMe = myName !== "" && s.name.toLowerCase() === myName;
          return (
            <tr key={s.id} className={isMe ? "is-me" : undefined} aria-current={isMe ? "true" : undefined}>
              <td>
                <span className="rank">
                  <Medal rank={i + 1} />
                  {i + 1}
                </span>
              </td>
              <td>
                {s.name}
                {isMe && <span className="sr-only"> (you)</span>}
              </td>
              <td className="num score">{s.score.toLocaleString()}</td>
              {!compact && (
                <>
                  <td className="num">{s.lines}</td>
                  <td className="col-optional">{formatDay(s.day)}</td>
                  <td>
                    <code title={s.seed}>{s.seed.slice(0, 8)}</code>
                  </td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}
