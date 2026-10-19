"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Sfx } from "../lib/sfx";

const STORAGE_KEY = "skill-arena:muted";

interface SoundContextValue {
  sfx: Sfx;
  muted: boolean;
  toggleMuted: () => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const sfx = useMemo(() => new Sfx(), []);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY) === "1";
    sfx.muted = stored;
    setMuted(stored);
  }, [sfx]);

  const toggleMuted = useCallback(() => {
    const next = !muted;
    sfx.muted = next;
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    if (!next) sfx.unlock();
    setMuted(next);
  }, [sfx, muted]);

  const value = useMemo(() => ({ sfx, muted, toggleMuted }), [sfx, muted, toggleMuted]);
  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) throw new Error("useSound must be used inside SoundProvider");
  return ctx;
}
