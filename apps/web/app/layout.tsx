import "@fontsource/press-start-2p/400.css";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ENGINE_VERSION } from "@skill-arena/engine";
import { SiteHeader } from "../components/SiteHeader";
import { SoundProvider } from "../components/SoundProvider";

export const metadata: Metadata = {
  title: "Hidden Checkers",
  description: "Checkers where far pieces stay hidden until you get close. Pay coins to peek.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SoundProvider>
          <div className="testnet-strip" role="note">
            <div className="page">
              <span className="badge">Play</span>
              <span>Hidden Checkers · coins are practice only · not real money.</span>
            </div>
          </div>
          <SiteHeader />
          <main className="page">{children}</main>
          <footer className="page site-footer">
            Hidden Checkers · Engine v{ENGINE_VERSION} · Practice coins only.
          </footer>
        </SoundProvider>
      </body>
    </html>
  );
}
