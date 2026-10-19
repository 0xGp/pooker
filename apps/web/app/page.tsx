import "./lobby.css";
import Link from "next/link";
import { tetris } from "@skill-arena/engine";
import { BlockfallIcon, CheckIcon, PaddleIcon, SnakeIcon, SudokuIcon, TrophyIcon, TitleCheckIcon } from "../components/icons";
import { BestToday, TodayTopScores } from "../components/lobby/LobbyScores";
import { TodayLabel } from "../components/lobby/TodayLabel";
import { Window } from "../components/Window";

const RUN_SECONDS = tetris.RUN_TICKS / tetris.TICKS_PER_SECOND;

export default function LobbyPage() {
  return (
    <div className="lobby">
      <h1 className="sr-only">Seedrush lobby</h1>
      <div className="lobby__main">
        <Window title="Featured game" icon={<BlockfallIcon size={16} />} id="featured">
          <div className="featured__grid">
            <div className="featured__art">
              <BlockfallIcon size={96} />
            </div>
            <div>
              <h3 className="featured__name">Blockfall</h3>
              <p className="featured__pitch">
                Stack falling blocks and clear lines before the clock runs out. Today&apos;s challenge gives everyone the same
                pieces in the same order, and your score only counts once your recorded inputs replay to the same result.
              </p>
              <dl className="featured__meta">
                <div>
                  <dt>Challenge:</dt>
                  <dd>
                    <TodayLabel />
                  </dd>
                </div>
                <div>
                  <dt>Run:</dt>
                  <dd>
                    {Math.floor(RUN_SECONDS / 60)}:{String(RUN_SECONDS % 60).padStart(2, "0")}
                  </dd>
                </div>
                <div>
                  <dt>Rules:</dt>
                  <dd>{tetris.TETRIS_RULESET_ID}</dd>
                </div>
              </dl>
              <div className="featured__actions">
                <Link href="/play/blockfall" className="btn btn--primary btn--big">
                  Play daily challenge
                </Link>
                <Link href="/play/blockfall?seed=random" className="btn btn--big">
                  Random seed
                </Link>
              </div>
            </div>
            <BestToday />
          </div>
        </Window>

        <div className="game-row">
          <Window title="Puzzle" icon={<BlockfallIcon size={16} />} id="tile-blockfall">
            <div className="game-tile__body">
              <BlockfallIcon size={32} />
              <div>
                <h3 className="game-tile__name">Blockfall</h3>
                <span className="game-tile__status">Free play · daily vault</span>
              </div>
              <p className="game-tile__desc">Line-clearing stacker. Two-minute seeded runs, highest score wins.</p>
              <div className="game-tile__actions">
                <Link href="/play/blockfall" className="btn btn--primary">
                  Play free
                </Link>
                <Link href="/play/blockfall?mode=paid" className="btn">
                  Daily vault
                </Link>
              </div>
            </div>
          </Window>
          <Window title="Arcade" icon={<PaddleIcon size={16} />} id="tile-paddle">
            <div className="game-tile__body">
              <PaddleIcon size={32} />
              <div>
                <h3 className="game-tile__name">Paddle Duel</h3>
                <span className="game-tile__status">Free play · daily vault</span>
              </div>
              <p className="game-tile__desc">Classic paddle game against a fixed computer opponent. Most points in two minutes.</p>
              <div className="game-tile__actions">
                <Link href="/play/paddle" className="btn btn--primary">
                  Play free
                </Link>
                <Link href="/play/paddle?mode=paid" className="btn">
                  Daily vault
                </Link>
              </div>
            </div>
          </Window>
          <Window title="Logic" icon={<SudokuIcon size={16} />} id="tile-sudoku">
            <div className="game-tile__body">
              <SudokuIcon size={32} />
              <div>
                <h3 className="game-tile__name">Sudoku</h3>
                <span className="game-tile__status">Free play · daily vault</span>
              </div>
              <p className="game-tile__desc">One unique-solution puzzle per seed. Fastest correct solve, with mistake penalties.</p>
              <div className="game-tile__actions">
                <Link href="/play/sudoku" className="btn btn--primary">
                  Play free
                </Link>
                <Link href="/play/sudoku?mode=paid" className="btn">
                  Daily vault
                </Link>
              </div>
            </div>
          </Window>
          <Window title="Classic" icon={<SnakeIcon size={16} />} id="tile-snake">
            <div className="game-tile__body">
              <SnakeIcon size={32} />
              <div>
                <h3 className="game-tile__name">Snake</h3>
                <span className="game-tile__status">Free play · daily vault</span>
              </div>
              <p className="game-tile__desc">Eat apples to grow longer and faster. Run into yourself and the run is over.</p>
              <div className="game-tile__actions">
                <Link href="/play/snake" className="btn btn--primary">
                  Play free
                </Link>
                <Link href="/play/snake?mode=paid" className="btn">
                  Daily vault
                </Link>
              </div>
            </div>
          </Window>
        </div>

        <Window title="Daily vaults" icon={<TrophyIcon size={16} />} id="tournaments">
          <div className="tournament-note">
            <ul>
              <li>Every game has a daily vault on Base Sepolia. It uses test ETH, which has no real value.</li>
              <li>Pay the entry once per day and get one ranked run on a secret seed shared by every entrant.</li>
              <li>The top three split the pool 60/25/15 after a 7% platform fee. Network gas is paid separately.</li>
              <li>Winners claim their own prize from the contract after a short challenge window. Too few entrants means full refunds.</li>
            </ul>
            <div className="featured__actions">
              <Link href="/vaults" className="btn btn--primary">
                See today&apos;s vaults
              </Link>
              <Link href="/fair-play" className="btn">
                How it works
              </Link>
            </div>
          </div>
        </Window>
      </div>

      <aside className="lobby__side" aria-label="Scores and fair play">
        <Window
          title="Today's top scores"
          icon={<TrophyIcon size={16} />}
          id="top-scores"
          flush
          statusbar={
            <>
              <span>Replay-checked by the server</span>
              <Link href="/leaderboard">Full leaderboard</Link>
            </>
          }
        >
          <TodayTopScores />
        </Window>
        <Window title="Fair play" icon={<TitleCheckIcon />} id="fair-play-summary">
          <ul className="check-list">
            <li>
              <CheckIcon />
              <span>Same seed, same pieces, same rules for every player.</span>
            </li>
            <li>
              <CheckIcon />
              <span>The game runs on a fixed 60-tick clock, so frame rate never changes the result.</span>
            </li>
            <li>
              <CheckIcon />
              <span>The server replays your inputs. A score is saved only when that replay matches.</span>
            </li>
          </ul>
          <p className="fair-play__link">
            <Link href="/selftest">Run the determinism self-test in this browser</Link>
          </p>
        </Window>
      </aside>
    </div>
  );
}
