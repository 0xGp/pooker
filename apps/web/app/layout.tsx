import "@fontsource/press-start-2p/400.css";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ENGINE_VERSION } from "@skill-arena/engine";
import { SiteHeader } from "../components/SiteHeader";
import { SoundProvider } from "../components/SoundProvider";

export const metadata: Metadata = {
  title: "Pooker",
  description:
    "Pooker — fog-of-war checkers. Far pieces stay hidden until you get close, or pay to Peek. Play online or vs Computer.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SoundProvider>
          <div className="testnet-strip" role="note">
            <div className="page">
              <span className="badge">Play</span>
              <span>Pooker · coins are practice only · not real money.</span>
            </div>
          </div>
          <SiteHeader />
          <main className="page">{children}</main>
          <footer className="page site-footer">
            Pooker · Engine v{ENGINE_VERSION} · Practice coins only.
          </footer>
        </SoundProvider>
      </body>
    </html>
  );
}
