import "../lobby.css";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon, TitleCheckIcon } from "../../components/icons";
import { Window } from "../../components/Window";

export const metadata: Metadata = {
  title: "How it works · Pooker",
};

export default function FairPlayPage() {
  return (
    <div className="lobby">
      <div className="lobby__main">
        <Window title="What is Pooker?" icon={<TitleCheckIcon />} headingLevel={1} id="fp">
          <div className="prose">
            <h3>The game</h3>
            <p>
              <strong>Pooker</strong> is checkers with hidden pieces. You always see your Gold army. Far
              Gray pieces stay hidden until you get next to them — or you <strong>Peek</strong> their last
              move trail (yellow glow on from / to / capture). Practice Peeks cost coins; encrypted Peeks
              cost a little Sepolia ETH. They get told you looked. On-chain, each piece is a locked box; your
              app only opens the ones you are allowed to see.
            </p>
            <h3>How to win</h3>
            <p>Capture or trap every Gray piece. Forced jumps; kings slide any distance on diagonals.</p>
            <h3>Fair play</h3>
            <ul className="check-list">
              <li>
                <CheckIcon />
                <span>You always see your own pieces</span>
              </li>
              <li>
                <CheckIcon />
                <span>Getting close reveals an enemy for free</span>
              </li>
              <li>
                <CheckIcon />
                <span>Paying to Peek notifies the other player</span>
              </li>
              <li>
                <CheckIcon />
                <span>Watchers never see the full hidden army</span>
              </li>
            </ul>
            <p className="fair-play__link">
              <Link href="/">Back to Pooker</Link>
            </p>
          </div>
        </Window>
      </div>
    </div>
  );
}
