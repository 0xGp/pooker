import "../lobby.css";
import type { Metadata } from "next";
import Link from "next/link";
import { tetris } from "@skill-arena/engine";
import { CheckIcon, TrophyIcon, TitleCheckIcon } from "../../components/icons";
import { Window } from "../../components/Window";

export const metadata: Metadata = {
  title: "Fair play · Seedrush",
};

export default function FairPlayPage() {
  return (
    <div className="lobby">
      <div className="lobby__main">
        <Window title="Fair play: how a score is checked" icon={<TitleCheckIcon />} headingLevel={1} id="fp">
          <div className="prose">
            <h3>One seed, the same game for everyone</h3>
            <p>
              Every run starts from a 32-byte seed. The seed drives a small, well-tested random generator (sfc32) that deals
              pieces from a shuffled bag of seven. Two players with the same seed get exactly the same pieces in exactly the
              same order.
            </p>
            <h3>A fixed clock, not your frame rate</h3>
            <p>
              The game advances in {tetris.TICKS_PER_SECOND} fixed ticks per second, so a run is always{" "}
              {tetris.RUN_TICKS.toLocaleString()} ticks long. A faster or slower screen changes how smoothly it is drawn,
              never what happens. All game math uses whole numbers, which every browser and server computes identically.
            </p>
            <h3>Your inputs are the proof</h3>
            <p>
              While you play, the game records each key press and release with the tick it happened on. When the run ends,
              the Next.js server replays those inputs from the seed and checks that it reaches the same score and the same
              final state. A run that does not replay exactly is rejected, and only an accepted run is saved on the
              leaderboard.
            </p>
            <h3>Daily vaults add a few more rules</h3>
            <p>
              A ranked vault run uses a secret seed that the server hands out only after your entry is paid on chain, and
              only once per wallet per day. The run must take at least as long in real time as it does in game ticks, and
              it has to arrive before its ticket expires. The seed is published after the day ends, so anyone can replay
              the winning runs.
            </p>
            <h3>What this does not prove</h3>
            <p>
              Replay checking proves a score is consistent with the inputs. It cannot prove a human pressed the keys. A
              program can solve a Sudoku instantly, and a bot could play the arcade games, so treat the vaults as a testnet
              experiment with test ETH.
            </p>
          </div>
        </Window>
      </div>
      <aside className="lobby__side" aria-label="Check it yourself">
        <Window title="Check it yourself" icon={<TrophyIcon size={16} />} id="fp-check">
          <ul className="check-list">
            <li>
              <CheckIcon />
              <span>
                <Link href="/selftest">Run the self-test</Link> to replay fixed test runs in this browser and compare them
                with the results recorded on the server side.
              </span>
            </li>
            <li>
              <CheckIcon />
              <span>Rules version {tetris.TETRIS_RULESET_ID} is pinned per run, so rule updates never change old scores.</span>
            </li>
          </ul>
        </Window>
      </aside>
    </div>
  );
}
