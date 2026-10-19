import "@fontsource/press-start-2p/400.css";
import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ENGINE_VERSION, tetris } from "@skill-arena/engine";
import { SiteHeader } from "../components/SiteHeader";
import { SoundProvider } from "../components/SoundProvider";
import { WalletProvider } from "../components/wallet/WalletProvider";

export const metadata: Metadata = {
  title: "Seedrush",
  description: "Classic 2D games on one shared daily seed. Pay in, play once, top three split the vault. Testnet prototype.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SoundProvider>
          <WalletProvider>
            <div className="testnet-strip" role="note">
              <div className="page">
                <span className="badge">Testnet</span>
                <span>Prototype. Not audited. Paid vaults use Base Sepolia test ETH, which has no real value.</span>
              </div>
            </div>
            <SiteHeader />
            <main className="page">{children}</main>
            <footer className="page site-footer">
              Seedrush prototype · Engine v{ENGINE_VERSION} · Rules {tetris.TETRIS_RULESET_ID} · Not for real funds.
            </footer>
          </WalletProvider>
        </SoundProvider>
      </body>
    </html>
  );
}
