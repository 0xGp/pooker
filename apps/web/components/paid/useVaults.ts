"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchVaults, type VaultsResponse } from "../../lib/vault-api";
import { useWallet } from "../wallet/WalletProvider";

export interface VaultsState {
  readonly data: VaultsResponse | null;
  readonly error: string | null;
  reload(): Promise<void>;
}

/** Vault snapshot from the server, refetched whenever the signed-in wallet changes. */
export function useVaults(): VaultsState {
  const { address, signedIn } = useWallet();
  const [data, setData] = useState<VaultsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const result = await fetchVaults();
    if (result.ok) {
      setData(result.value);
      setError(null);
    } else {
      setError(result.error);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, address, signedIn]);

  return { data, error, reload };
}
