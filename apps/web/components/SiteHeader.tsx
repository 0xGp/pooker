"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TrophyIcon } from "./icons";
import { MuteButton } from "./MuteButton";

const TABS = [
  { href: "/", label: "Play" },
  { href: "/fair-play", label: "How it works" },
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
        <Link href="/" className="wordmark" aria-label="Hidden Checkers home">
          <TrophyIcon size={32} />
          <span>
            <span className="wordmark__text">Hidden Checkers</span>
            <span className="wordmark__sub">See enemies when you get close · pay to peek</span>
          </span>
        </Link>
        <div className="wallet-slot">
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
