"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  createPublicClient,
  createWalletClient,
  custom,
  getAddress,
  http,
  isHex,
  numberToHex,
  type Address,
  type EIP1193Provider,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { createSiweMessage } from "viem/siwe";
import { publicChainConfig, type PublicChainConfig } from "../../lib/vault";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

const DEV_WALLET_KEY = "seedrush:dev-wallet";

/** Local Anvil only: private keys from NEXT_PUBLIC_DEV_WALLET_KEYS, for testing without an extension. */
function devKeys(config: PublicChainConfig | null): `0x${string}`[] {
  if (!config || config.chain.id !== foundry.id) return [];
  return (process.env.NEXT_PUBLIC_DEV_WALLET_KEYS ?? "")
    .split(",")
    .map((k) => k.trim())
    .filter((k): k is `0x${string}` => isHex(k) && k.length === 66);
}

export interface WalletState {
  readonly config: PublicChainConfig | null;
  readonly publicClient: PublicClient | null;
  readonly address: Address | null;
  readonly signedIn: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly hasInjected: boolean;
  readonly devAccounts: readonly Address[];
  connect(devIndex?: number): Promise<void>;
  signIn(): Promise<boolean>;
  signOut(): Promise<void>;
  walletClient(): Promise<WalletClient>;
  clearError(): void;
}

const WalletContext = createContext<WalletState | null>(null);

export function useWallet(): WalletState {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}

function message(error: unknown): string {
  if (error && typeof error === "object" && "shortMessage" in error && typeof error.shortMessage === "string") return error.shortMessage;
  return error instanceof Error ? error.message.split("\n")[0]! : "Something went wrong.";
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const config = useMemo(() => publicChainConfig(), []);
  const keys = useMemo(() => devKeys(config), [config]);
  const devAccounts = useMemo(() => keys.map((k) => privateKeyToAccount(k).address), [keys]);
  const publicClient = useMemo(
    () => (config ? (createPublicClient({ chain: config.chain, transport: http(config.rpcUrl) }) as PublicClient) : null),
    [config],
  );
  const [address, setAddress] = useState<Address | null>(null);
  const [devIndex, setDevIndex] = useState<number | null>(null);
  const [sessionWallet, setSessionWallet] = useState<Address | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasInjected, setHasInjected] = useState(false);

  useEffect(() => {
    const provider = window.ethereum;
    setHasInjected(Boolean(provider));
    if (!config) return;
    const savedDev = Number(window.localStorage.getItem(DEV_WALLET_KEY) ?? "-1");
    if (keys[savedDev]) {
      setDevIndex(savedDev);
      setAddress(privateKeyToAccount(keys[savedDev]).address);
    } else if (provider) {
      void provider
        .request({ method: "eth_accounts" })
        .then((accounts) => setAddress(accounts[0] ? getAddress(accounts[0]) : null))
        .catch(() => undefined);
    }
    void fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json() as Promise<{ wallet: string | null }>)
      .then((body) => setSessionWallet(body.wallet ? getAddress(body.wallet) : null))
      .catch(() => setSessionWallet(null));
  }, [config, keys]);

  useEffect(() => {
    const provider = window.ethereum;
    if (!provider || devIndex !== null) return;
    const onAccounts = (accounts: string[]) => setAddress(accounts[0] ? getAddress(accounts[0]) : null);
    provider.on("accountsChanged", onAccounts);
    return () => provider.removeListener("accountsChanged", onAccounts);
  }, [devIndex]);

  const walletClient = useCallback(async (): Promise<WalletClient> => {
    if (!config) throw new Error("Paid play is not configured.");
    if (devIndex !== null) {
      return createWalletClient({ account: privateKeyToAccount(keys[devIndex]!), chain: config.chain, transport: http(config.rpcUrl) });
    }
    const provider = window.ethereum;
    if (!provider) throw new Error("No browser wallet found. Install MetaMask or Coinbase Wallet.");
    const client = createWalletClient({ chain: config.chain, transport: custom(provider) });
    const [account] = await client.requestAddresses();
    if (!account) throw new Error("The wallet did not share an account.");
    const chainId = await client.getChainId();
    if (chainId !== config.chain.id) {
      try {
        await client.switchChain({ id: config.chain.id });
      } catch {
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: numberToHex(config.chain.id),
              chainName: config.chain.name,
              nativeCurrency: config.chain.nativeCurrency,
              rpcUrls: [config.rpcUrl],
              blockExplorerUrls: config.chain.blockExplorers ? [config.chain.blockExplorers.default.url] : undefined,
            },
          ],
        });
      }
    }
    return createWalletClient({ account, chain: config.chain, transport: custom(provider) });
  }, [config, devIndex, keys]);

  const connect = useCallback(
    async (index?: number) => {
      setError(null);
      setBusy(true);
      try {
        if (index !== undefined && keys[index]) {
          setDevIndex(index);
          setAddress(privateKeyToAccount(keys[index]).address);
          window.localStorage.setItem(DEV_WALLET_KEY, String(index));
          return;
        }
        setDevIndex(null);
        window.localStorage.removeItem(DEV_WALLET_KEY);
        const provider = window.ethereum;
        if (!provider) throw new Error("No browser wallet found. Install MetaMask or Coinbase Wallet.");
        const client = createWalletClient({ transport: custom(provider) });
        const [account] = await client.requestAddresses();
        setAddress(account ? getAddress(account) : null);
      } catch (e) {
        setError(message(e));
      } finally {
        setBusy(false);
      }
    },
    [keys],
  );

  const signIn = useCallback(async (): Promise<boolean> => {
    if (!config || !address) return false;
    setError(null);
    setBusy(true);
    try {
      const nonceRes = await fetch("/api/auth/nonce", { cache: "no-store" });
      const nonceBody = (await nonceRes.json()) as { nonce?: string; error?: string };
      if (!nonceRes.ok || !nonceBody.nonce) throw new Error(nonceBody.error ?? "Could not start sign-in.");
      const siwe = createSiweMessage({
        domain: window.location.host,
        address,
        statement: "Sign in to Seedrush. This signature does not cost gas or move funds.",
        uri: window.location.origin,
        version: "1",
        chainId: config.chain.id,
        nonce: nonceBody.nonce,
      });
      const client = await walletClient();
      const signature = await client.signMessage({ account: client.account ?? address, message: siwe });
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: siwe, signature }),
      });
      const body = (await res.json()) as { wallet?: string; error?: string };
      if (!res.ok || !body.wallet) throw new Error(body.error ?? "Sign-in failed.");
      setSessionWallet(getAddress(body.wallet));
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, [address, config, walletClient]);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSessionWallet(null);
    setAddress(null);
    setDevIndex(null);
    window.localStorage.removeItem(DEV_WALLET_KEY);
  }, []);

  const value = useMemo<WalletState>(
    () => ({
      config,
      publicClient,
      address,
      signedIn: Boolean(address && sessionWallet && address === sessionWallet),
      busy,
      error,
      hasInjected,
      devAccounts,
      connect,
      signIn,
      signOut,
      walletClient,
      clearError: () => setError(null),
    }),
    [config, publicClient, address, sessionWallet, busy, error, hasInjected, devAccounts, connect, signIn, signOut, walletClient],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
