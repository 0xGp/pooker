import "../lobby.css";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon, TitleCheckIcon } from "../../components/icons";
import { Window } from "../../components/Window";

export const metadata: Metadata = {
  title: "How it works · Hidden Checkers",
};

export default function FairPlayPage() {
  return (
    <div className="lobby">
      <div className="lobby__main">
        <Window title="How Hidden Checkers works" icon={<TitleCheckIcon />} headingLevel={1} id="fp">
          <div className="prose">
            <h3>The idea</h3>
            <p>
              It&apos;s normal checkers, but you can&apos;t see far-away enemy pieces. Get next to them and they show
              up. Or spend coins to peek at the middle of the board for one turn.
            </p>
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
                <span>Paying to peek tells the other player you looked</span>
              </li>
              <li>
                <CheckIcon />
                <span>People watching should not see every hidden piece</span>
              </li>
            </ul>
            <p className="fair-play__link">
              <Link href="/">Back to the game</Link>
            </p>
          </div>
        </Window>
      </div>
    </div>
  );
}
