"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TrophyIcon } from "./icons";
import { MuteButton } from "./MuteButton";
import { WalletButton } from "./wallet/WalletButton";

const TABS = [
  { href: "/", label: "Lobby" },
  { href: "/vaults", label: "Daily vaults" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/fair-play", label: "Fair play" },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/play");
  return pathname.startsWith(href);
}

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <div className="page site-header__top">
        <Link href="/" className="wordmark" aria-label="Seedrush lobby">
          <TrophyIcon size={32} />
          <span>
            <span className="wordmark__text">Seedrush</span>
            <span className="wordmark__sub">Same seed for everyone. Top three take the vault.</span>
          </span>
        </Link>
        <div className="wallet-slot">
          <WalletButton />
          <MuteButton />
        </div>
      </div>
      <nav className="tabs" aria-label="Sections">
        <div className="page">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              className="tab"
              aria-current={isActive(pathname, tab.href) ? "page" : undefined}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
