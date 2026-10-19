"use client";

import { useState } from "react";
import { shortAddress } from "../../lib/vault";
import { useWallet } from "./WalletProvider";

export function WalletButton() {
  const wallet = useWallet();
  const [menu, setMenu] = useState(false);

  if (!wallet.config) {
    return (
      <>
        <span className="wallet-slot__status">Free play, no wallet needed</span>
        <button type="button" className="btn" disabled title="Paid vaults are not configured on this server">
          Connect wallet
        </button>
      </>
    );
  }

  const status = wallet.error ? (
    <span className="wallet-slot__status wallet-slot__status--error" role="alert">
      {wallet.error}
    </span>
  ) : (
    <span className="wallet-slot__status">
      {wallet.address ? shortAddress(wallet.address) : `${wallet.config.chain.name} · test ETH`}
      {wallet.address && (wallet.signedIn ? " · signed in" : " · not signed in")}
    </span>
  );

  if (wallet.address && wallet.signedIn) {
    return (
      <>
        {status}
        <button type="button" className="btn" onClick={() => void wallet.signOut()}>
          Sign out
        </button>
      </>
    );
  }

  if (wallet.address) {
    return (
      <>
        {status}
        <button type="button" className="btn btn--primary" disabled={wallet.busy} onClick={() => void wallet.signIn()}>
          {wallet.busy ? "Check your wallet…" : "Sign in"}
        </button>
      </>
    );
  }

  const hasDev = wallet.devAccounts.length > 0;
  return (
    <>
      {status}
      <div className="wallet-menu">
        <button
          type="button"
          className="btn btn--primary"
          disabled={wallet.busy}
          aria-expanded={hasDev ? menu : undefined}
          onClick={() => (hasDev ? setMenu((v) => !v) : void wallet.connect())}
        >
          Connect wallet
        </button>
        {hasDev && menu && (
          <div className="wallet-menu__list" role="menu">
            {wallet.hasInjected && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  void wallet.connect();
                }}
              >
                Browser wallet
              </button>
            )}
            {wallet.devAccounts.map((account, i) => (
              <button
                key={account}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  void wallet.connect(i);
                }}
              >
                Dev account {i + 1} · {shortAddress(account)}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
