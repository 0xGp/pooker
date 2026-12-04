"use client";

import "./ciphercheck.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ciphercheck } from "@skill-arena/engine";
import type { Address } from "viem";
import { zeroAddress } from "viem";
import {
  createOnchainMatch,
  createSoloOnchainMatch,
  decryptAllowedCells,
  encryptBoardPayload,
  ensurePookerGasSponsored,
  joinOnchainMatch,
  markBoardSealed,
  openVisionBatch,
  peekMoveTrail,
  pookerConfigured,
  queueEncryptedMove,
  readMatch,
  readPookerWalletBalance,
  restoreManagedPookerWallet,
  SEPOLIA_FAUCET_GOOGLE,
  submitSealedBatches,
  useSystemPookerWallet,
  visionCellIndexes,
  warmPookerFhe,
} from "../../lib/pooker-fhe";
import {
  registerDevice,
  loadDevice,
  createMatch,
  playMove,
  peek as peekLive,
  watchRandomLive,
  getView,
  listChat,
  sendChat,
  openMatchEvents,
  type DeviceSession,
  type MatchView,
  type ChatMessage,
} from "../../lib/cc-api";
import { humanError } from "../../lib/human-error";
import { PookerMusic, type PookerTrackInfo } from "../../lib/pooker-music";
import { useSound } from "../SoundProvider";

type ToastKind = "info" | "ok" | "warn" | "err";
type Toast = { id: number; kind: ToastKind; text: string };

type Phase = "lobby" | "waiting" | "sealing" | "play";
type PlayKind = "practice" | "solo" | "open" | "friend" | "watch";
type WalletKind = "none" | "system";

const HOW_STEPS = [
  {
    title: "1 · Your board",
    body: "You always see Gold. Far Gray stays hidden until you get next to them — empty dark squares may still hide enemies.",
    img: "/pooker/board.png",
    alt: "Pooker board with Gold visible and far pieces hidden",
    visual: "board" as const,
  },
  {
    title: "2 · Move",
    body: "Tap a Gold piece, then a glowing square. If you can jump, you must. Kings slide any distance on diagonals.",
    img: null,
    alt: "",
    visual: "move" as const,
  },
  {
    title: "3 · Lock",
    body: "On encrypted tables, every piece locks on-chain before the board opens. When you see private · ready, explorers still cannot dump the army.",
    img: null,
    alt: "",
    visual: "lock" as const,
  },
  {
    title: "4 · Peek",
    body: "After they move, pay to light their last trail (from / to / capture) in yellow. Practice uses coins; on-chain uses a little Sepolia. They get told you peeked.",
    img: "/pooker/peek-glow.jpg",
    alt: "Yellow Peek glow on the last move trail",
    visual: "peek" as const,
  },
  {
    title: "5 · Win",
    body: "Capture or trap every Gray piece. Choose vs Computer, a random table, or a friend — same rules.",
    img: null,
    alt: "",
    visual: "win" as const,
  },
];

function pieceClass(cell: number): string {
  if (cell === 1) return "cc-piece is-you";
  if (cell === 2) return "cc-piece is-you is-king";
  if (cell === 3) return "cc-piece is-enemy";
  if (cell === 4) return "cc-piece is-enemy is-king";
  return "";
}

function shortAddr(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

const ARMY = 12;

/** Captured pieces from a full (unfogged) board: goldCaps = taken by Gray, grayCaps = taken by Gold. */
function capsFromCells(cells: ArrayLike<number>): { goldCaps: number; grayCaps: number } {
  let goldLeft = 0;
  let grayLeft = 0;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i]!;
    if (c === 1 || c === 2) goldLeft += 1;
    else if (c === 3 || c === 4) grayLeft += 1;
  }
  return {
    goldCaps: Math.max(0, ARMY - goldLeft),
    grayCaps: Math.max(0, ARMY - grayLeft),
  };
}

export function PookerConfidential() {
  const { muted, toggleMuted, sfx } = useSound();
  const chainReady = pookerConfigured();
  const cancelWait = useRef(false);
  const musicRef = useRef<PookerMusic | null>(null);
  if (!musicRef.current) musicRef.current = new PookerMusic();

  const [howOpen, setHowOpen] = useState(true);
  const [howStep, setHowStep] = useState(0);
  const [modesOpen, setModesOpen] = useState(false);
  const [musicOn, setMusicOn] = useState(true);
  const [nowPlaying, setNowPlaying] = useState<PookerTrackInfo | null>(null);
  const [endSplashDismissed, setEndSplashDismissed] = useState(false);
  const endSplashPlayed = useRef<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const [phase, setPhase] = useState<Phase>("lobby");

  const pushToast = useCallback((text: string, kind: ToastKind = "info") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 5200);
  }, []);

  const fail = useCallback(
    (err: unknown, fallback: string) => {
      const text = humanError(err, fallback);
      setLog(text);
      pushToast(text, "err");
    },
    [pushToast],
  );
  const [playKind, setPlayKind] = useState<PlayKind>("practice");
  const [account, setAccount] = useState<Address | null>(null);
  const [walletKind, setWalletKind] = useState<WalletKind>("none");
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletBalance, setWalletBalance] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [copiedField, setCopiedField] = useState<"address" | null>(null);

  const openModes = useCallback((_tab?: "wallet" | "table") => {
    setModesOpen(true);
  }, []);

  const refreshWalletBalance = useCallback(async (addr?: Address | null) => {
    const a = addr ?? account;
    if (!a) {
      setWalletBalance(null);
      return;
    }
    try {
      const bal = await readPookerWalletBalance(a);
      setWalletBalance(bal);
    } catch {
      /* keep last */
    }
  }, [account]);

  const openWalletModal = useCallback(async () => {
    setWalletModalOpen(true);
    const addr = account ?? restoreManagedPookerWallet();
    if (addr) {
      setAccount(addr);
      setWalletKind("system");
      await refreshWalletBalance(addr);
    }
  }, [account, refreshWalletBalance]);

  const copyAddress = useCallback(async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField("address");
      window.setTimeout(() => setCopiedField(null), 1800);
      pushToast("Wallet address copied.", "ok");
    } catch {
      pushToast("Could not copy — select the address manually.", "warn");
    }
  }, [pushToast]);
  const [match, setMatch] = useState(() => ciphercheck.CiphercheckMatch.start());
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [bank, setBank] = useState(100);
  const [log, setLog] = useState(
    chainReady
      ? "System wallet runs encrypt / decrypt in the background. Open the cabinet to play."
      : "Practice ready. Set NEXT_PUBLIC_POOKER_ADDRESS for on-chain.",
  );
  const [busy, setBusy] = useState(false);
  const [sealProgress, setSealProgress] = useState("");
  const [chainMatchId, setChainMatchId] = useState<bigint | null>(null);
  const [fheLive, setFheLive] = useState(false);
  const [boardPrivate, setBoardPrivate] = useState(false);
  const [painted, setPainted] = useState<number[] | null>(null);
  const [joinInput, setJoinInput] = useState("");
  const [waitHint, setWaitHint] = useState("");
  const [sealPct, setSealPct] = useState(0);
  const [device, setDevice] = useState<DeviceSession | null>(() => loadDevice());
  /** Practice/host live SQLite table (watchable by guests). */
  const [liveMatchId, setLiveMatchId] = useState<string | null>(null);
  const [liveSeat, setLiveSeat] = useState<string | null>(null);
  const [liveView, setLiveView] = useState<MatchView | null>(null);
  const [watchMatchId, setWatchMatchId] = useState<string | null>(null);
  const [watchSeat, setWatchSeat] = useState<string | null>(null);
  const [watchView, setWatchView] = useState<MatchView | null>(null);
  const [guestNo, setGuestNo] = useState<number | null>(null);
  const [guestName, setGuestName] = useState<string | null>(null);
  const [watchEmpty, setWatchEmpty] = useState(false);
  const [watchModeLabel, setWatchModeLabel] = useState<string | null>(null);
  const [galleryDraft, setGalleryDraft] = useState("");
  const [galleryChat, setGalleryChat] = useState<ChatMessage[]>([]);
  /** Bird’s-eye: cells drop in randomly until the board is complete. */
  const [assembleReveal, setAssembleReveal] = useState<Set<number> | null>(null);
  const [assembleDone, setAssembleDone] = useState(false);
  const assembleTimer = useRef<number | null>(null);
  /** Ignore stale polls that finish after a newer move response. */
  const liveMoveNRef = useRef(-1);
  const busyRef = useRef(false);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const state = useMemo(() => {
    void tick;
    return match.state;
  }, [match, tick]);

  const fog = useMemo(() => {
    void tick;
    return match.visibleFor("player");
  }, [match, tick]);

  const watching = playKind === "watch";
  const rawWatchBoard = watching && watchView ? watchView.cells : null;
  const board = (() => {
    if (watching) {
      const source = rawWatchBoard ?? Array.from({ length: ciphercheck.CELLS }, () => 0);
      if (!assembleReveal) return source;
      return source.map((c, i) => (assembleReveal.has(i) ? c : 0));
    }
    if (liveView && playKind === "practice") return liveView.cells;
    return painted ?? Array.from(fog);
  })();

  const moves = useMemo(() => {
    void tick;
    if (liveView && playKind === "practice") return liveView.legalMoves;
    return match.movesFor("player");
  }, [match, tick, liveView, playKind]);

  const targets = useMemo(() => {
    if (selected === null) return new Set<number>();
    return new Set(moves.filter((m) => m.from === selected).map((m) => m.to));
  }, [moves, selected]);

  const youCount = board.filter((c) => c === 1 || c === 2).length;
  const seenEnemy = board.filter((c) => c === 3 || c === 4).length;
  const vsCpu = playKind === "practice" || playKind === "solo";
  const liveTurn = liveView?.turn ?? state.turn;
  const liveWinner = liveView?.winner ?? state.winner;
  const matchWinner = watching ? watchView?.winner ?? null : liveWinner;
  const myTurn = !watching && liveTurn === "player" && !liveWinner;
  /** Board-end splash: win/lose for players; gold/gray for bird’s-eye. */
  const endSplash = (() => {
    if (phase !== "play" || !matchWinner || matchWinner === "draw" || endSplashDismissed) return null;
    if (watching) {
      return matchWinner === "player"
        ? { kind: "win" as const, title: "Gold wins", sub: "Bird’s-eye · match over" }
        : { kind: "lose" as const, title: "Gray wins", sub: "Bird’s-eye · match over" };
    }
    return matchWinner === "player"
      ? { kind: "win" as const, title: "You win", sub: "Every Gray piece is gone" }
      : {
          kind: "lose" as const,
          title: vsCpu ? "Computer wins" : "Opponent wins",
          sub: "Better luck next table",
        };
  })();
  /** Right tray: Gold caps = Gray ate them; Gray caps = Gold ate them. */
  const { goldCaps, grayCaps } = (() => {
    if (watching && watchView) {
      return { goldCaps: watchView.capsGold ?? 0, grayCaps: watchView.capsGray ?? 0 };
    }
    if (liveView && (playKind === "practice" || playKind === "watch")) {
      return { goldCaps: liveView.capsGold ?? 0, grayCaps: liveView.capsGray ?? 0 };
    }
    return capsFromCells(match.state.cells);
  })();
  const turnText = liveWinner
    ? liveWinner === "player"
      ? "You win — every Gray piece is gone"
      : liveWinner === "draw"
        ? "Draw"
        : vsCpu
          ? "Computer wins"
          : "Opponent wins"
    : watching
      ? watchEmpty
        ? assembleDone
          ? "No games are available"
          : "Looking for an active Computer or PvP table…"
        : watchView?.winner
          ? "Match over — bird’s-eye watch"
          : `Bird’s-eye · ${watchModeLabel ?? "live"} · ${watchView?.turn === "player" ? "Gold" : "Gray"} to play`
      : myTurn
        ? "Your turn — tap a Gold piece, then a glow"
        : vsCpu
          ? "Computer’s turn"
          : "Waiting — opponent’s turn";

  const requireWallet = (): Address | null => {
    if (!chainReady) {
      setLog("Deploy Pooker.sol and set NEXT_PUBLIC_POOKER_ADDRESS in .env.local");
      return null;
    }
    if (!account) {
      setLog("Preparing your system wallet…");
      return null;
    }
    return account;
  };

  /**
   * One system wallet per device (localStorage). Only creates on first open of this browser.
   * No MetaMask — encrypt/decrypt stay in the background.
   */
  const ensureSystemWallet = async (): Promise<Address | null> => {
    if (!chainReady) {
      setLog("Deploy Pooker.sol and set NEXT_PUBLIC_POOKER_ADDRESS in .env.local");
      return null;
    }
    try {
      const restored = account ?? restoreManagedPookerWallet();
      const addr = restored ?? (await useSystemPookerWallet());
      setAccount(addr);
      setWalletKind("system");
      void warmPookerFhe().catch(() => undefined);
      try {
        const { funded, balance } = await ensurePookerGasSponsored(addr);
        setWalletBalance(balance ?? null);
        setLog(
          funded
            ? `Device wallet ${shortAddr(addr)} topped up · ${balance} ETH.`
            : `Device wallet ${shortAddr(addr)} · ${balance ?? "balance ok"} ETH.`,
        );
        const low = balance != null && Number(balance) < 0.005;
        if (low) {
          setWalletModalOpen(true);
          pushToast("Low Sepolia ETH — fund this device wallet to encrypt.", "warn");
        }
      } catch (gasErr) {
        await refreshWalletBalance(addr);
        setWalletModalOpen(true);
        fail(gasErr, "Sponsor dry — fund your device wallet with Sepolia ETH.");
      }
      return addr;
    } catch (e) {
      fail(e, "Could not open device wallet");
      return null;
    }
  };

  /** Silent Sepolia top-up from server deployer key (system wallets). */
  const prepGas = async (wallet: Address, kind: WalletKind) => {
    if (kind !== "system") return;
    setSealProgress("Preparing wallet…");
    setLog("Preparing your wallet for on-chain play…");
    try {
      const { funded, balance } = await ensurePookerGasSponsored(wallet);
      setWalletBalance(balance ?? null);
      if (funded) {
        setLog(`Wallet ready · balance ${balance ?? "ok"} ETH. Starting encrypted match…`);
      } else if (balance != null && Number(balance) < 0.005) {
        setWalletModalOpen(true);
        throw new Error("Not enough Sepolia ETH for gas. Fund your device wallet.");
      }
    } catch (e) {
      await refreshWalletBalance(wallet);
      setWalletModalOpen(true);
      throw e;
    }
  };

  const finishEncryptedEnter = async (
    m: ciphercheck.CiphercheckMatch,
    matchId: bigint,
    kind: PlayKind,
    readyMsg: string,
  ) => {
    setPainted(Array.from(m.visibleFor("player")));
    setFheLive(true);
    setBoardPrivate(true);
    setSelected(null);
    setTick((t) => t + 1);
    setBank(100);
    setPlayKind(kind);
    setEndSplashDismissed(false);
    endSplashPlayed.current = null;
    setPhase("play");
    setLog(readyMsg);
    sfx.play("clear");
  };

  const openPrivateView = async (wallet: Address, matchId: bigint, m: ciphercheck.CiphercheckMatch) => {
    setSealProgress("Opening your private view…");
    setSealPct(92);
    const fogged = m.visibleFor("player");
    const cells = visionCellIndexes(m.state.cells, fogged);
    await openVisionBatch(wallet, matchId, cells);
    const decrypted = await decryptAllowedCells(matchId, cells);
    const next = new Array(ciphercheck.CELLS).fill(0);
    for (const [i, v] of Object.entries(decrypted)) next[Number(i)] = v;
    for (let i = 0; i < fogged.length; i++) {
      if (fogged[i] && !next[i]) next[i] = fogged[i]!;
    }
    setPainted(next);
    setSealPct(100);
  };

  /** Encrypt in parallel with match create, then one-shot seal — board UI only after lock. */
  const lockBoardBeforePlay = async (wallet: Address, matchId: bigint, m: ciphercheck.CiphercheckMatch) => {
    setPhase("sealing");
    setSealProgress("Locking army on-chain…");
    setSealPct(55);
    const batches = await encryptBoardPayload(wallet, m.state.cells, (label) => {
      setSealProgress(label);
      const m2 = /Encrypting (\d+)\/(\d+)/.exec(label);
      if (m2) setSealPct(40 + Math.round((Number(m2[1]) / Number(m2[2])) * 20));
    });
    await submitSealedBatches(wallet, matchId, batches, (done, total) => {
      setSealProgress(`Sealing ${done}/${total} on-chain…`);
      setSealPct(60 + Math.round((done / Math.max(total, 1)) * 25));
    });
    setSealProgress("Closing the board…");
    setSealPct(88);
    await markBoardSealed(wallet, matchId);
    await openPrivateView(wallet, matchId, m);
  };

  const sealHostBoard = async (wallet: Address, matchId: bigint, m: ciphercheck.CiphercheckMatch) => {
    await lockBoardBeforePlay(wallet, matchId, m);
  };

  useEffect(() => {
    const restored = restoreManagedPookerWallet();
    if (restored) {
      setAccount(restored);
      setWalletKind("system");
      setLog(`Device wallet ${shortAddr(restored)} ready on this browser.`);
      void warmPookerFhe().catch(() => undefined);
      void readPookerWalletBalance(restored).then(setWalletBalance).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const music = musicRef.current!;
    music.setHandlers({
      onTrack: setNowPlaying,
      onError: (msg) => pushToast(msg, "warn"),
    });
    return () => music.stop();
  }, [pushToast]);

  useEffect(() => {
    musicRef.current?.setMuted(muted || !musicOn);
  }, [muted, musicOn]);

  useEffect(() => {
    const music = musicRef.current!;
    if (phase === "play" && musicOn && !muted) {
      sfx.unlock();
      void music.start();
    } else {
      music.stop();
    }
  }, [phase, musicOn, muted, sfx]);

  useEffect(() => {
    if (!endSplash) return;
    const key = `${watching ? watchMatchId : liveMatchId ?? chainMatchId ?? "local"}:${endSplash.kind}:${endSplash.title}`;
    if (endSplashPlayed.current === key) return;
    endSplashPlayed.current = key;
    sfx.unlock();
    sfx.play(endSplash.kind === "win" ? "quad" : "over");
  }, [endSplash, watching, watchMatchId, liveMatchId, chainMatchId, sfx]);



  const clearAssemble = useCallback(() => {
    if (assembleTimer.current != null) {
      window.clearInterval(assembleTimer.current);
      assembleTimer.current = null;
    }
    setAssembleReveal(null);
  }, []);

  /** Shuffle indices and reveal cells one-by-one (board fixing itself together). */
  const startBirdAssemble = useCallback(() => {
    clearAssemble();
    setAssembleDone(false);
    const order = Array.from({ length: ciphercheck.CELLS }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i]!;
      order[i] = order[j]!;
      order[j] = tmp;
    }
    setAssembleReveal(new Set());
    let cursor = 0;
    assembleTimer.current = window.setInterval(() => {
      cursor += 1 + Math.floor(Math.random() * 3);
      const slice = order.slice(0, Math.min(cursor, order.length));
      setAssembleReveal(new Set(slice));
      if (cursor >= order.length) {
        clearAssemble();
        setAssembleReveal(null);
        setAssembleDone(true);
      }
    }, 28);
  }, [clearAssemble]);

  /** Practice = live SQLite CPU match so guests can bird’s-eye watch in real time. */
  const startLocal = async () => {
    cancelWait.current = true;
    setBusy(true);
    setModesOpen(false);
    clearAssemble();
    try {
      let d = device ?? loadDevice();
      if (!d) {
        d = await registerDevice(`Play${Math.floor(Math.random() * 900 + 100)}`);
        setDevice(d);
      }
      const created = await createMatch(d, "cpu");
      const view = await getView(created.matchId, created.seatToken);
      liveMoveNRef.current = view.moveN;
      setLiveMatchId(created.matchId);
      setLiveSeat(created.seatToken);
      setLiveView(view);
      setWatchMatchId(null);
      setWatchSeat(null);
      setWatchView(null);
      setGuestNo(null);
      setGuestName(null);
      setGalleryChat([]);
      setMatch(ciphercheck.CiphercheckMatch.start());
      setTick((t) => t + 1);
      setSelected(null);
      setChainMatchId(null);
      setFheLive(false);
      setBoardPrivate(false);
      setPlayKind("practice");
      setPainted(view.cells);
      setBank(100);
      setEndSplashDismissed(false);
      endSplashPlayed.current = null;
      setPhase("play");
      setLog(
        "Practice is live — guests can Join as guest and bird’s-eye this table. Far Gray stays hidden until contact or Peek.",
      );
      pushToast("Practice table is live for bird’s-eye guests.", "ok");
      sfx.play("start");
    } catch (e) {
      fail(e, "Could not open practice table");
      setModesOpen(true);
    } finally {
      setBusy(false);
    }
  };

  /** Bird’s-eye guest: map onto an active Computer or PvP table. */
  const startWatchRandom = async () => {
    setBusy(true);
    setModesOpen(false);
    setLiveMatchId(null);
    setLiveSeat(null);
    setLiveView(null);
    setWatchEmpty(false);
    setWatchModeLabel(null);
    setGalleryChat([]);
    setPlayKind("watch");
    setFheLive(false);
    setBoardPrivate(false);
    setChainMatchId(null);
    setSelected(null);
    setPainted(null);
    setWatchView(null);
    setEndSplashDismissed(false);
    endSplashPlayed.current = null;
    setPhase("play");
    startBirdAssemble();
    try {
      let d = device ?? loadDevice();
      if (!d) {
        d = await registerDevice(`Watch${Math.floor(Math.random() * 900 + 100)}`);
        setDevice(d);
      }
      const w = await watchRandomLive(d);
      setWatchMatchId(w.matchId);
      setWatchSeat(w.seatToken);
      setGuestNo(w.guestNo);
      setGuestName(w.displayName);
      setWatchEmpty(false);
      setWatchModeLabel(w.mode === "cpu" ? "vs Computer" : "PvP");
      const view = await getView(w.matchId, w.seatToken);
      setWatchView(view);
      setPainted(view.cells);
      const chat = await listChat(w.matchId, w.seatToken);
      mergeGallery(chat.messages ?? []);
      setLog(
        `${w.displayName} · bird’s-eye · ${w.mode === "cpu" ? "Computer" : "PvP"} · match ${w.matchId.slice(0, 8)}…`,
      );
      pushToast(`${w.displayName} joined an active ${w.mode === "cpu" ? "Computer" : "PvP"} table.`, "ok");
      sfx.play("start");
    } catch (e) {
      // Still finish assemble, then show empty board message.
      setWatchMatchId(null);
      setWatchSeat(null);
      setWatchView(null);
      setGuestNo(null);
      setGuestName(null);
      setWatchEmpty(true);
      setWatchModeLabel(null);
      setLog("No active Computer or PvP games to watch right now.");
      pushToast(humanError(e, "No active games available"), "warn");
    } finally {
      setBusy(false);
    }
  };

  /** Merge gallery messages by id so every guest sees the same live room. */
  const mergeGallery = useCallback((incoming: ChatMessage[]) => {
    const galleryOnly = incoming.filter((m) => m.channel === "gallery");
    setGalleryChat((prev) => {
      const map = new Map<number, ChatMessage>();
      // Keep optimistic (-id) only until the server echo arrives.
      for (const m of prev) {
        if (m.id < 0) map.set(m.id, m);
      }
      for (const m of galleryOnly) map.set(m.id, m);
      const serverBodies = new Set(galleryOnly.map((m) => `${m.fromLabel}|${m.body}`));
      for (const [id, m] of [...map.entries()]) {
        if (id < 0 && serverBodies.has(`${m.fromLabel}|${m.body}`)) map.delete(id);
      }
      return [...map.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  /** Real-time board + gallery for guests (fast chat poll + SSE). */
  useEffect(() => {
    if (!watching || !watchMatchId || !watchSeat) return;
    let dead = false;
    const syncBoard = async () => {
      try {
        const view = await getView(watchMatchId, watchSeat);
        if (!dead) setWatchView(view);
      } catch {
        /* keep last */
      }
    };
    const syncChat = async () => {
      try {
        const chat = await listChat(watchMatchId, watchSeat);
        if (!dead) mergeGallery(chat.messages ?? []);
      } catch {
        /* keep last */
      }
    };
    const syncAll = async () => {
      await Promise.all([syncBoard(), syncChat()]);
    };
    void syncAll();
    const stopEs = openMatchEvents(watchMatchId, watchSeat, (ev) => {
      if (ev.type === "chat") void syncChat();
      else void syncAll();
    });
    const boardId = window.setInterval(() => void syncBoard(), 1600);
    const chatId = window.setInterval(() => void syncChat(), 700);
    return () => {
      dead = true;
      stopEs();
      window.clearInterval(boardId);
      window.clearInterval(chatId);
    };
  }, [watching, watchMatchId, watchSeat, mergeGallery]);

  /** Players see watcher presence while hosting a live practice table. */
  useEffect(() => {
    if (watching || !liveMatchId || !liveSeat || phase !== "play") return;
    let dead = false;
    let intervalId = 0;
    const applyView = (view: MatchView) => {
      if (view.moveN < liveMoveNRef.current) return;
      liveMoveNRef.current = view.moveN;
      setLiveView(view);
      setPainted(view.cells);
      if (view.status === "finished" && intervalId) {
        window.clearInterval(intervalId);
        intervalId = 0;
      }
    };
    const sync = async () => {
      if (busyRef.current) return;
      try {
        const view = await getView(liveMatchId, liveSeat);
        if (dead) return;
        applyView(view);
      } catch {
        /* keep */
      }
    };
    void sync();
    const stopEs = openMatchEvents(liveMatchId, liveSeat, () => {
      void sync();
    });
    intervalId = window.setInterval(() => void sync(), 1600);
    return () => {
      dead = true;
      stopEs();
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [watching, liveMatchId, liveSeat, phase]);

  /** Encrypted vs Computer — lock first, then reveal play UI already private. */
  const startSoloEncrypted = async () => {
    setBusy(true);
    const wallet = await ensureSystemWallet();
    if (!wallet) {
      setBusy(false);
      return;
    }
    cancelWait.current = true;
    setModesOpen(false);
    setPlayKind("solo");
    setPhase("sealing");
    setBoardPrivate(false);
    setSealPct(5);
    setSealProgress("Preparing wallet…");
    try {
      await prepGas(wallet, "system");
      setSealPct(15);
      const m = ciphercheck.CiphercheckMatch.start();
      setMatch(m);
      // Encrypt army while the match is created — board stays hidden until both finish.
      setSealProgress("Encrypting your army…");
      const encryptJob = encryptBoardPayload(wallet, m.state.cells, (label) => {
        setSealProgress(label);
        const hit = /Encrypting (\d+)\/(\d+)/.exec(label);
        if (hit) setSealPct(20 + Math.round((Number(hit[1]) / Number(hit[2])) * 35));
      });
      setSealProgress("Opening on-chain match…");
      const matchId = await createSoloOnchainMatch(wallet);
      setChainMatchId(matchId);
      setSealPct(58);
      const batches = await encryptJob;
      setSealProgress("Sealing board on-chain…");
      await submitSealedBatches(wallet, matchId, batches, (done, total) => {
        setSealProgress(`Sealing ${done}/${total}…`);
        setSealPct(60 + Math.round((done / Math.max(total, 1)) * 25));
      });
      setSealProgress("Closing the board…");
      setSealPct(88);
      await markBoardSealed(wallet, matchId);
      await openPrivateView(wallet, matchId, m);
      await finishEncryptedEnter(
        m,
        matchId,
        "solo",
        `Board encrypted · private · ready · match #${matchId}`,
      );
    } catch (e) {
      setPhase("lobby");
      setModesOpen(true);
      fail(e, "Could not lock the board");
      pushToast("Board stay unlocked — try again when ready.", "warn");
    } finally {
      setBusy(false);
      setSealProgress("");
      setSealPct(0);
    }
  };

  /** Open table / random — createMatch, wait for anyone, then lock. */
  const startOpenTable = async () => {
    setBusy(true);
    const wallet = await ensureSystemWallet();
    if (!wallet) {
      setBusy(false);
      return;
    }
    cancelWait.current = false;
    setPlayKind("open");
    setBoardPrivate(false);
    try {
      setPhase("sealing");
      await prepGas(wallet, "system");
      setSealProgress("Opening on-chain table…");
      const m = ciphercheck.CiphercheckMatch.start();
      setMatch(m);
      const matchId = await createOnchainMatch(wallet);
      setChainMatchId(matchId);
      setPhase("waiting");
      setWaitHint(`Table #${matchId}`);
      setLog(`Table #${matchId} open. Share this number — or wait for a random join.`);
      setBusy(false);

      while (!cancelWait.current) {
        const row = await readMatch(matchId);
        const p2 = row[1] as Address;
        if (p2 && p2 !== zeroAddress) {
          setBusy(true);
          setLog(`Opponent joined ${shortAddr(p2)}. Encrypting the board…`);
          await sealHostBoard(wallet, matchId, m);
          await finishEncryptedEnter(
            m,
            matchId,
            "open",
            `All pieces encrypted · match #${matchId} · private · ready to play.`,
          );
          return;
        }
        setWaitHint(`Table #${matchId} · waiting for opponent…`);
        await sleep(2800);
      }
    } catch (e) {
      setPhase("lobby");
      fail(e, "Could not open table");
    } finally {
      setBusy(false);
      setSealProgress("");
    }
  };

  /** Host a friend match — same as open table, clearer copy. */
  const startFriendHost = async () => {
    setBusy(true);
    const wallet = await ensureSystemWallet();
    if (!wallet) {
      setBusy(false);
      return;
    }
    cancelWait.current = false;
    setPlayKind("friend");
    setBoardPrivate(false);
    try {
      setPhase("sealing");
      await prepGas(wallet, "system");
      setSealProgress("Creating friend match…");
      const m = ciphercheck.CiphercheckMatch.start();
      setMatch(m);
      const matchId = await createOnchainMatch(wallet);
      setChainMatchId(matchId);
      setPhase("waiting");
      setWaitHint(`Friend code #${matchId}`);
      setLog(`Send friend code #${matchId}. When they join, we lock every piece.`);
      setBusy(false);

      while (!cancelWait.current) {
        const row = await readMatch(matchId);
        const p2 = row[1] as Address;
        if (p2 && p2 !== zeroAddress) {
          setBusy(true);
          setLog(`Friend ${shortAddr(p2)} joined. Encrypting all pieces…`);
          await sealHostBoard(wallet, matchId, m);
          await finishEncryptedEnter(
            m,
            matchId,
            "friend",
            `All pieces encrypted · match #${matchId} · your board is private · ready with friend.`,
          );
          return;
        }
        setWaitHint(`Friend code #${matchId} · waiting…`);
        await sleep(2800);
      }
    } catch (e) {
      setPhase("lobby");
      fail(e, "Could not create friend match");
    } finally {
      setBusy(false);
      setSealProgress("");
    }
  };

  const joinFriend = async () => {
    setBusy(true);
    const wallet = await ensureSystemWallet();
    if (!wallet) {
      setBusy(false);
      return;
    }
    const raw = joinInput.trim();
    if (!/^\d+$/.test(raw)) {
      setLog("Enter the match number your friend sent.");
      setBusy(false);
      return;
    }
    const matchId = BigInt(raw);
    cancelWait.current = false;
    setPlayKind("friend");
    setBoardPrivate(false);
    try {
      setPhase("sealing");
      await prepGas(wallet, "system");
      setSealProgress(`Joining match #${matchId}…`);
      await joinOnchainMatch(wallet, matchId);
      setChainMatchId(matchId);
      const m = ciphercheck.CiphercheckMatch.start();
      setMatch(m);
      setPhase("waiting");
      setWaitHint(`Joined #${matchId}`);
      setLog(`Joined #${matchId}. Waiting for host to encrypt the board…`);
      setBusy(false);

      while (!cancelWait.current) {
        const row = await readMatch(matchId);
        const sealed = Boolean(row[3]);
        if (sealed) {
          setBusy(true);
          setPhase("sealing");
          setSealProgress("Board locked — opening your private view…");
          const fogged = m.visibleFor("player");
          const cells = visionCellIndexes(m.state.cells, fogged);
          try {
            await openVisionBatch(wallet, matchId, cells);
          } catch {
            // may already be allowed
          }
          const decrypted = await decryptAllowedCells(matchId, cells);
          const next = new Array(ciphercheck.CELLS).fill(0);
          for (const [i, v] of Object.entries(decrypted)) next[Number(i)] = v;
          for (let i = 0; i < fogged.length; i++) {
            if (fogged[i] && !next[i]) next[i] = fogged[i]!;
          }
          setPainted(next);
          await finishEncryptedEnter(
            m,
            matchId,
            "friend",
            `All pieces encrypted · match #${matchId} · private · ready to play with opponent.`,
          );
          return;
        }
        setWaitHint(`Joined #${matchId} · host encrypting…`);
        await sleep(2800);
      }
    } catch (e) {
      setPhase("lobby");
      fail(e, "Join failed");
    } finally {
      setBusy(false);
      setSealProgress("");
    }
  };

  const runCpu = async (m: ciphercheck.CiphercheckMatch, chainId: bigint | null, useFhe: boolean) => {
    if (m.state.winner || m.state.turn !== "cpu") return;
    const hops = m.cpuMove();
    setTick((t) => t + 1);
    setPainted(Array.from(m.visibleFor("player")));
    // Never block the board — seal CPU hops in the background when live.
    if (useFhe && chainId !== null && account) {
      for (const mv of hops) {
        queueEncryptedMove({
          account,
          matchId: chainId,
          from: mv.from,
          to: mv.to,
          capture: mv.capture,
          pieceFrom: 0,
          pieceTo: m.state.cells[mv.to]!,
          pieceCapture: 0,
        });
      }
    }
  };

  const onCell = async (i: number) => {
    if (!myTurn || busy || liveWinner) return;
    const sideMoves = moves;
    if (selected === null) {
      if (sideMoves.some((m) => m.from === i)) {
        setSelected(i);
        sfx.play("move");
      }
      return;
    }
    const mv = sideMoves.find((m) => m.from === selected && m.to === i);
    if (!mv) {
      if (sideMoves.some((m) => m.from === i)) setSelected(i);
      else setSelected(null);
      return;
    }

    setBusy(true);
    try {
      // Live practice: server-authoritative so bird’s-eye guests see moves in real time.
      if (playKind === "practice" && liveMatchId && liveSeat) {
        const next = await playMove(liveMatchId, liveSeat, mv);
        if (next.moveN >= liveMoveNRef.current) {
          liveMoveNRef.current = next.moveN;
          setLiveView(next);
          setPainted(next.cells);
        }
        setSelected(null);
        sfx.play(mv.capture !== null ? "clear" : "move");
        const watchers =
          next.watchersOnline > 0
            ? ` · ${next.watchersOnline} guest${next.watchersOnline === 1 ? "" : "s"} watching`
            : "";
        setLog(
          next.winner
            ? next.winner === "player"
              ? `You win.${watchers}`
              : `Computer wins.${watchers}`
            : next.turn === "player"
              ? `Your turn.${watchers}`
              : `Computer’s turn.${watchers}`,
        );
        if (next.notify && next.watchersOnline > 0) pushToast(next.notify, "info");
        return;
      }

      const pieceToBefore = match.state.cells[mv.from]!;
      match.apply(mv, "player");
      const pieceTo = match.state.cells[mv.to]!;
      setTick((t) => t + 1);
      setSelected(null);
      setPainted(Array.from(match.visibleFor("player")));
      sfx.play(mv.capture !== null ? "clear" : "move");

      // UI moves instantly; encrypt syncs chain in the background (see console).
      if (fheLive && chainMatchId !== null && account) {
        queueEncryptedMove({
          account,
          matchId: chainMatchId,
          from: mv.from,
          to: mv.to,
          capture: mv.capture,
          pieceFrom: 0,
          pieceTo: pieceTo || pieceToBefore,
          pieceCapture: 0,
        });
        setLog("Move played · encrypt syncing in background.");
      }

      if (vsCpu && !match.state.winner && match.state.turn === "cpu") {
        setLog("Computer moving…");
        await runCpu(match, chainMatchId, fheLive);
        setLog(match.state.winner ? turnText : "Your turn.");
      }
    } catch (e) {
      fail(e, "Move failed");
    } finally {
      setBusy(false);
    }
  };

  const onPeek = async () => {
    if (busy || liveWinner) return;
    const peekLeft = liveView?.peekLeft ?? state.peekLeft.player;
    if (peekLeft > 0) return;
    const cost = liveView?.glimpseCost ?? state.glimpseCost;
    if (!fheLive && bank < cost) {
      setLog(`Need ${cost} coins to Peek.`);
      return;
    }
    setBusy(true);
    try {
      if (playKind === "practice" && liveMatchId && liveSeat) {
        const next = await peekLive(liveMatchId, liveSeat);
        if (next.moveN >= liveMoveNRef.current) {
          liveMoveNRef.current = next.moveN;
          setLiveView(next);
          setPainted(next.cells);
        }
        setBank((b) => b - next.cost);
        const msg = next.peekNotify || "Peek on — yellow glow on their last move.";
        setLog(msg);
        pushToast(msg, "ok");
        sfx.play("clear");
        return;
      }

      // Preview trail without spending Peek yet — on-chain must succeed first when FHE is live.
      const other = "cpu" as const;
      const trailPreview =
        (match.state.lastTrail?.[other]?.length
          ? [...match.state.lastTrail[other]!]
          : match.state.lastMove[other]
            ? ciphercheck.moveTrailCells(match.state.lastMove[other]!)
            : []) ?? [];
      if (trailPreview.length === 0) {
        throw new Error("No opponent move to Peek yet — wait for them to move first.");
      }

      if (fheLive && chainMatchId !== null && account) {
        setLog("Paying Sepolia Peek fee · opening last-move cells…");
        await peekMoveTrail(account, chainMatchId, trailPreview, state.peekFeeWei);
      }

      const { notify, cells } = match.castGlimpse("player");
      if (!fheLive) setBank((b) => b - state.glimpseCost);
      setTick((t) => t + 1);
      setPainted(Array.from(match.visibleFor("player")));
      const msg = notify || "Peek on — yellow glow on their last move.";
      setLog(msg);
      pushToast(msg, "ok");
      sfx.play("clear");
      // Unlock the board now — Relayer decrypt paints trail cells in the background.
      setBusy(false);

      if (fheLive && chainMatchId !== null && account) {
        const matchId = chainMatchId;
        const peekCells = cells;
        void (async () => {
          try {
            try {
              await openVisionBatch(account, matchId, peekCells);
            } catch {
              // peekMoveTrail already allows
            }
            const decrypted = await decryptAllowedCells(matchId, peekCells);
            setPainted((prev) => {
              const next = [...(prev ?? Array.from(match.visibleFor("player")))];
              for (const [i, v] of Object.entries(decrypted)) next[Number(i)] = v;
              return next;
            });
            setLog("Peek decrypt ready · yellow trail cells opened.");
          } catch (err) {
            console.warn("[Pooker] background Peek decrypt failed", err);
            pushToast("Peek fee landed — decrypt still syncing. You can keep playing.", "info");
          }
        })();
      }
    } catch (e) {
      fail(e, "Peek failed");
    } finally {
      setBusy(false);
    }
  };

  const backLobby = () => {
    cancelWait.current = true;
    clearAssemble();
    setPhase("lobby");
    setSelected(null);
    setFheLive(false);
    setBoardPrivate(false);
    setChainMatchId(null);
    setPainted(null);
    setWaitHint("");
    setSealProgress("");
    setLiveMatchId(null);
    setLiveSeat(null);
    setLiveView(null);
    setWatchMatchId(null);
    setWatchSeat(null);
    setWatchView(null);
    setGuestNo(null);
    setGuestName(null);
    setWatchEmpty(false);
    setWatchModeLabel(null);
    setAssembleDone(false);
    setEndSplashDismissed(false);
    endSplashPlayed.current = null;
    setGalleryChat([]);
    openModes();
    setLog(account ? `System wallet ${shortAddr(account)}. Pick a table.` : "Open the cabinet — encrypted play uses a system wallet in the background.");
  };

  const sendGallery = async () => {
    if (!watchMatchId || !watchSeat || !galleryDraft.trim()) return;
    const body = galleryDraft.trim();
    const optimistic: ChatMessage = {
      id: -Date.now(),
      channel: "gallery",
      fromSeat: guestNo != null ? `guest#${guestNo}` : "guest",
      fromLabel: guestName ?? (guestNo != null ? `Guest #${guestNo}` : "Guest"),
      toSeat: null,
      body,
      createdAt: new Date().toISOString(),
    };
    setGalleryDraft("");
    setGalleryChat((prev) => [...prev, optimistic]);
    try {
      await sendChat(watchMatchId, watchSeat, "gallery", body);
      const chat = await listChat(watchMatchId, watchSeat);
      mergeGallery(chat.messages ?? []);
    } catch (e) {
      setGalleryChat((prev) => prev.filter((m) => m.id !== optimistic.id));
      setGalleryDraft(body);
      fail(e, "Gallery chat failed");
    }
  };

  const modeLabel =
    playKind === "solo"
      ? "vs Computer · encrypted"
      : playKind === "open"
        ? "Open table · encrypted"
        : playKind === "friend"
          ? "Friend · encrypted"
          : playKind === "watch"
            ? "Bird’s-eye watch"
            : "Practice";

  return (
    <div className="cc cc--confidential">
      <div className="cc-toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`cc-toast is-${t.kind}`} role="status">
            {t.text}
          </div>
        ))}
      </div>
      <header className="cc-header">
        <div className="cc-header__brand">
          Pooker
          <small>
            {fheLive && boardPrivate
              ? `Encrypted · match #${chainMatchId} · private`
              : account
                ? `${shortAddr(account)} · this device`
                : "Hidden checkers · get close to see · pay to Peek"}
          </small>
        </div>
        <div className="cc-header__actions">
          <div className="cc-header__stats">
            <button
              type="button"
              className={`cc-pill cc-pill--wallet ${account ? "is-ready" : ""}`}
              onClick={() => void openWalletModal()}
              title="Device wallet · copy address · fund Sepolia"
            >
              <strong>{account ? shortAddr(account) : "Wallet"}</strong>
              <span>
                {account
                  ? walletBalance != null
                    ? `${Number(walletBalance).toFixed(4)} ETH`
                    : "device"
                  : "tap to open"}
              </span>
            </button>
            <div className="cc-pill">
              <strong>{bank}</strong>
              <span>coins</span>
            </div>
            <div className="cc-pill">
              <strong>{youCount}</strong>
              <span>yours</span>
            </div>
            <div className="cc-pill">
              <strong>{seenEnemy}</strong>
              <span>seen</span>
            </div>
            <div className={`cc-pill cc-pill--turn ${fheLive ? "is-you" : "is-watch"}`}>
              <strong>{fheLive ? "LOCK" : "PLAY"}</strong>
              <span>{fheLive ? "on-chain" : "local"}</span>
            </div>
          </div>
          <button
            type="button"
            className="cc-btn"
            onClick={() => {
              setHowStep(0);
              setHowOpen(true);
            }}
          >
            How to play
          </button>
          <button
            type="button"
            className="cc-btn"
            disabled={muted}
            title={muted ? "Unmute SFX first" : musicOn ? "Music on (Audius)" : "Music off"}
            onClick={() => {
              sfx.unlock();
              setMusicOn((on) => !on);
            }}
          >
            {musicOn && !muted ? "Music on" : "Music off"}
          </button>
          <button
            type="button"
            className="cc-btn"
            onClick={() => {
              toggleMuted();
              sfx.unlock();
            }}
          >
            {muted ? "Sound off" : "Sound on"}
          </button>
        </div>
      </header>
      {phase === "play" && nowPlaying && musicOn && !muted && (
        <p className="cc-now-playing" role="status">
          Now playing · {nowPlaying.title} — {nowPlaying.artist}
        </p>
      )}

      {walletModalOpen && (
        <div
          className="cc-modal cc-modal--rise"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cc-wallet-fund-title"
          onClick={() => setWalletModalOpen(false)}
        >
          <div className="cc-modal__cabinet cc-modal__cabinet--wallet" onClick={(e) => e.stopPropagation()}>
            <div className="cc-modal__cabinet-bar" aria-hidden="true" />
            <p className="cc-modal__eyebrow">This device</p>
            <h2 id="cc-wallet-fund-title" className="cc-modal__title">
              Fund your wallet
            </h2>
            <p className="cc-modal__lead">
              One Sepolia wallet is saved on this browser. We only create a new one on a new device. Copy the address,
              get free test ETH from Google’s faucet, then encrypt play can run in the background.
            </p>

            {account ? (
              <div className="cc-fund-box">
                <div className="cc-fund-row">
                  <span className="cc-fund-label">Address</span>
                  <code className="cc-fund-addr">{account}</code>
                  <button type="button" className="cc-btn cc-btn--spell" onClick={() => void copyAddress(account)}>
                    {copiedField === "address" ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="cc-fund-row">
                  <span className="cc-fund-label">Balance</span>
                  <strong>{walletBalance != null ? `${walletBalance} ETH` : "…"}</strong>
                  <button
                    type="button"
                    className="cc-btn"
                    disabled={walletBusy}
                    onClick={() => {
                      setWalletBusy(true);
                      void refreshWalletBalance(account).finally(() => setWalletBusy(false));
                    }}
                  >
                    Refresh
                  </button>
                </div>
                {device?.deviceId ? (
                  <div className="cc-fund-row">
                    <span className="cc-fund-label">Device id</span>
                    <code className="cc-fund-addr">{device.deviceId}</code>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="cc-modal__lead">No wallet yet — start encrypted play once and we’ll create one for this device.</p>
            )}

            <ol className="cc-fund-steps">
              <li>Copy the address above.</li>
              <li>
                Open{" "}
                <a href={SEPOLIA_FAUCET_GOOGLE} target="_blank" rel="noreferrer">
                  Google Cloud Sepolia faucet
                </a>
                .
              </li>
              <li>Paste your address · request Sepolia ETH · wait for the tx.</li>
              <li>Come back here · Refresh · then start Encrypted vs Computer.</li>
            </ol>

            <p className="cc-modal__lead">
              Need ~0.01+ ETH for seal gas. On-chain Peek also costs 0.0005 ETH. Practice mode does not need Sepolia.
            </p>

            <div className="cc-cabinet-foot">
              <button type="button" className="cc-btn" onClick={() => setWalletModalOpen(false)}>
                Close
              </button>
              <a className="cc-btn cc-btn--spell" href={SEPOLIA_FAUCET_GOOGLE} target="_blank" rel="noreferrer">
                Open Google faucet
              </a>
              {!account ? (
                <button
                  type="button"
                  className="cc-btn cc-btn--spell"
                  disabled={walletBusy || !chainReady}
                  onClick={() => {
                    setWalletBusy(true);
                    void ensureSystemWallet()
                      .then((a) => a && refreshWalletBalance(a))
                      .finally(() => setWalletBusy(false));
                  }}
                >
                  Create device wallet
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {howOpen && (
        <div className="cc-modal" role="dialog" aria-modal="true" aria-labelledby="cc-how-title">
          <div className="cc-modal__card cc-modal__card--howto" onClick={(e) => e.stopPropagation()}>
            <p className="cc-modal__eyebrow">
              How to play · step {howStep + 1} of {HOW_STEPS.length}
            </p>
            <h2 id="cc-how-title" className="cc-modal__title">
              {HOW_STEPS[howStep]!.title}
            </h2>

            <div
              className={`cc-howto-visual ${HOW_STEPS[howStep]!.visual === "peek" ? "is-peek" : ""}`}
              aria-hidden={HOW_STEPS[howStep]!.img ? undefined : true}
            >
              {HOW_STEPS[howStep]!.img ? (
                <img src={HOW_STEPS[howStep]!.img!} alt={HOW_STEPS[howStep]!.alt} />
              ) : HOW_STEPS[howStep]!.visual === "move" ? (
                <div className="cc-howto-demo cc-howto-demo--move">
                  <div className="cc-howto-demo__row">
                    <span className="cc-piece is-you" />
                    <span className="cc-howto-demo__arrow">→</span>
                    <span className="cc-howto-demo__target" />
                  </div>
                  <p>Tap piece · then glow square</p>
                </div>
              ) : HOW_STEPS[howStep]!.visual === "lock" ? (
                <div className="cc-howto-demo cc-howto-demo--lock">
                  <div className="cc-howto-demo__locks">
                    <i /><i /><i /><i /><i /><i />
                  </div>
                  <p>Pieces lock · private · ready</p>
                </div>
              ) : (
                <div className="cc-howto-demo cc-howto-demo--win">
                  <span className="cc-piece is-you is-king" />
                  <p>Capture or trap every Gray</p>
                </div>
              )}
            </div>

            <p className="cc-modal__lead">{HOW_STEPS[howStep]!.body}</p>

            <div className="cc-howto-dots" role="tablist" aria-label="How to play steps">
              {HOW_STEPS.map((step, i) => (
                <button
                  key={step.title}
                  type="button"
                  role="tab"
                  aria-selected={i === howStep}
                  className={`cc-howto-dot ${i === howStep ? "is-on" : ""} ${i < howStep ? "is-done" : ""}`}
                  onClick={() => setHowStep(i)}
                />
              ))}
            </div>

            <div className="cc-howto-nav">
              <button
                type="button"
                className="cc-btn"
                disabled={howStep === 0}
                onClick={() => setHowStep((s) => Math.max(0, s - 1))}
              >
                Back
              </button>
              {howStep < HOW_STEPS.length - 1 ? (
                <button type="button" className="cc-btn cc-btn--spell" onClick={() => setHowStep((s) => s + 1)}>
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  className="cc-btn cc-btn--spell"
                  onClick={() => {
                    setHowOpen(false);
                    setHowStep(0);
                    openModes();
                  }}
                >
                  Got it · choose table
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {phase === "sealing" && (
        <div className="cc-modal cc-modal--rise" role="dialog" aria-modal="true" aria-labelledby="cc-lock-title">
          <div className="cc-modal__cabinet cc-modal__cabinet--lock" onClick={(e) => e.stopPropagation()}>
            <div className="cc-modal__cabinet-bar" aria-hidden="true" />
            <p className="cc-modal__eyebrow">Locking table</p>
            <h2 id="cc-lock-title" className="cc-modal__title">
              Encrypting the board
            </h2>
            <p className="cc-modal__lead">
              Pieces lock before you see the board — when it opens, it is already private and ready.
            </p>
            <div className="cc-lock-meter" aria-hidden="true">
              <div className="cc-lock-meter__fill" style={{ width: `${Math.max(sealPct, 8)}%` }} />
            </div>
            <p className="cc-lock-meter__label">{sealProgress || "Locking…"}</p>
          </div>
        </div>
      )}

      {phase === "waiting" && (
        <div className="cc-modal cc-modal--rise" role="dialog" aria-modal="true" aria-labelledby="cc-wait-title">
          <div className="cc-modal__cabinet" onClick={(e) => e.stopPropagation()}>
            <div className="cc-modal__cabinet-bar" aria-hidden="true" />
            <p className="cc-modal__eyebrow">Table open</p>
            <h2 id="cc-wait-title" className="cc-modal__title">
              Waiting for opponent
            </h2>
            <p className="cc-modal__lead">{waitHint || "Share your match number."}</p>
            <p className="cc-modal__lead">When they join, the board encrypts first — then play UI opens locked.</p>
            <button type="button" className="cc-btn" onClick={backLobby}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {modesOpen && phase === "lobby" && (
        <div className="cc-modal cc-modal--rise" role="dialog" aria-modal="true" aria-labelledby="cc-modes-title">
          <div className="cc-modal__cabinet" onClick={(e) => e.stopPropagation()}>
            <div className="cc-modal__cabinet-bar" aria-hidden="true" />
            <p className="cc-modal__eyebrow">Table cabinet</p>
            <h2 id="cc-modes-title" className="cc-modal__title">
              How do you want to play?
            </h2>

            <div className="cc-cabinet-panel" role="tabpanel">
              <p className="cc-modal__lead">
                Encrypted tables use one wallet per device (saved in this browser). Encrypt stays in the background.
                {account
                  ? ` Ready · ${shortAddr(account)}.`
                  : " First encrypted play creates your device wallet — tap Wallet in the header to copy & fund it."}
              </p>

              <div className="cc-lock-grid cc-lock-grid--bird" role="group" aria-label="Play modes">
                <button
                  type="button"
                  className="cc-lock-card cc-lock-card--watch"
                  disabled={busy}
                  onClick={() => void startWatchRandom()}
                >
                  <span className="cc-lock-card__tag">Bird’s-eye</span>
                  <strong>
                    <span aria-hidden="true">🐦 </span>Join as guest
                  </strong>
                  <span>Watch any active Computer or PvP table — both armies + gallery. Empty if none are live.</span>
                </button>
                <button
                  type="button"
                  className="cc-lock-card"
                  disabled={busy || !chainReady}
                  onClick={() => {
                    setModesOpen(false);
                    void startSoloEncrypted();
                  }}
                >
                  <span className="cc-lock-card__tag">Encrypted</span>
                  <strong>vs Computer</strong>
                  <span>Lock all pieces in the background, then play vs Computer on-chain.</span>
                </button>
                <button
                  type="button"
                  className="cc-lock-card"
                  disabled={busy || !chainReady}
                  onClick={() => {
                    setModesOpen(false);
                    void startOpenTable();
                  }}
                >
                  <span className="cc-lock-card__tag">Encrypted</span>
                  <strong>Random table</strong>
                  <span>Open a table. When someone joins, pieces encrypt and you play.</span>
                </button>
                <button
                  type="button"
                  className="cc-lock-card"
                  disabled={busy || !chainReady}
                  onClick={() => {
                    setModesOpen(false);
                    void startFriendHost();
                  }}
                >
                  <span className="cc-lock-card__tag">Encrypted</span>
                  <strong>Invite friend</strong>
                  <span>Get a friend code. They join, then the board locks private.</span>
                </button>
                <button
                  type="button"
                  className="cc-lock-card cc-lock-card--soft"
                  disabled={busy}
                  onClick={() => {
                    void startLocal();
                  }}
                >
                  <span className="cc-lock-card__tag">Live</span>
                  <strong>Practice</strong>
                  <span>Live table guests can bird’s-eye — hidden pieces until contact or Peek.</span>
                </button>
              </div>

              <div className="cc-spell cc-spell--in-modal">
                <strong>Join friend</strong>
                <p>Paste the match number they sent. Board encrypts when the host locks it.</p>
                <div className="cc-join-row">
                  <input
                    className="cc-join-input"
                    inputMode="numeric"
                    placeholder="Match #"
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value)}
                    disabled={busy || !chainReady}
                    aria-label="Friend match number"
                  />
                  <button
                    type="button"
                    className="cc-btn cc-btn--spell"
                    disabled={busy || !chainReady}
                    onClick={() => {
                      setModesOpen(false);
                      void joinFriend();
                    }}
                  >
                    Join encrypted
                  </button>
                </div>
              </div>

              {!chainReady && (
                <p className="cc-modal__lead">On-chain tables need NEXT_PUBLIC_POOKER_ADDRESS in your env.</p>
              )}

              <div className="cc-cabinet-foot">
                <button type="button" className="cc-btn" onClick={() => setModesOpen(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className={`cc-shell ${phase === "play" ? "cc-shell--captures" : "cc-shell--play"}`}>
        <aside className="cc-pane cc-pane--left" aria-label="Play">
          <span className="cc-pane__label">A · PLAY</span>
          <h2 className="cc-pane__title">Match</h2>

          {phase === "lobby" && (
            <>
              <div className="cc-spell">
                <strong>Ready</strong>
                <p>
                  {account
                    ? `${shortAddr(account)} · this device · open the cabinet (tap Wallet to fund Sepolia).`
                    : "Open the cabinet and pick a table. Tap Wallet anytime to copy your address and fund via Google faucet."}
                </p>
              </div>
              <button
                type="button"
                className="cc-btn cc-btn--spell"
                disabled={busy || howOpen}
                onClick={() => openModes()}
              >
                Open table cabinet
              </button>
            </>
          )}

          {phase === "play" && (
            <>
              {watching && (
                <div className="cc-ready cc-ready--watch" role="status">
                  <strong>
                    🐦 Bird’s-eye
                    {watchEmpty
                      ? ""
                      : ` · ${guestName ?? (guestNo != null ? `Guest #${guestNo}` : "guest")}`}
                  </strong>
                  <p>
                    {watchEmpty
                      ? assembleDone
                        ? "No active Computer or PvP games right now. Come back when a table is playing."
                        : "Assembling the board while we look for an active table…"
                      : `Live ${watchModeLabel ?? "match"} ${watchMatchId ? `${watchMatchId.slice(0, 8)}…` : ""}. You see both armies. No moves / Peek — gallery chat is watchers-only.`}
                  </p>
                </div>
              )}
              {!watching && liveView && (liveView.watchersOnline > 0 || liveView.watcherCount > 0) && (
                <div className="cc-ready cc-ready--watch" role="status">
                  <strong>
                    🐦 {liveView.watchersOnline} online · {liveView.watcherCount} guest
                    {liveView.watcherCount === 1 ? "" : "s"}
                  </strong>
                  <p>
                    {liveView.seats
                      .filter((s) => s.role === "guest")
                      .map((s) => `${s.displayName}${s.online ? "" : " (idle)"}`)
                      .join(" · ") || "Bird’s-eye gallery is open."}
                  </p>
                </div>
              )}
              {boardPrivate && fheLive && (
                <div className="cc-ready cc-ready--ok" role="status">
                  <strong>Board encrypted · private · ready</strong>
                  <p>
                    Match #{chainMatchId?.toString()} · {modeLabel}. Only allowed squares open in your browser.
                  </p>
                </div>
              )}
              {!watching && (
                <div className="cc-spell">
                  <strong>Peek last move</strong>
                  <p>
                    {fheLive
                      ? "Pay 0.0005 Sepolia ETH · system wallet sends the Peek fee in the background, then opens the yellow trail."
                      : `Spend ${liveView?.glimpseCost ?? state.glimpseCost} coins to yellow-glow their last move trail for one turn.`}{" "}
                    They get notified.
                  </p>
                  <button
                    type="button"
                    className="cc-btn cc-btn--spell"
                    disabled={
                      busy ||
                      !!liveWinner ||
                      (liveView ? liveView.peekLeft > 0 : state.peekLeft.player > 0) ||
                      (!fheLive && bank < (liveView?.glimpseCost ?? state.glimpseCost)) ||
                      (liveView ? liveView.canPeek !== true : !state.lastMove.cpu)
                    }
                    onClick={() => void onPeek()}
                  >
                    {(liveView ? liveView.peekLeft > 0 : state.peekLeft.player > 0)
                      ? "Peek is on"
                      : (liveView ? liveView.canPeek !== true : !state.lastMove.cpu)
                        ? "Peek (wait for their move)"
                        : fheLive
                          ? "Peek (−0.0005 ETH)"
                          : `Peek (−${liveView?.glimpseCost ?? state.glimpseCost})`}
                  </button>
                </div>
              )}
              {watching && !watchEmpty && (
                <div className="cc-spell">
                  <strong>Gallery room · {guestName ?? "Guest"}</strong>
                  <p>
                    Live for every guest on this {watchModeLabel ?? "active"} table
                    {watchMatchId ? ` (${watchMatchId.slice(0, 8)}…)` : ""}. Players never see this chat.
                  </p>
                  <ul className="cc-chat__list cc-chat__list--compact">
                    {galleryChat.filter((m) => m.channel === "gallery").length === 0 && (
                      <li className="cc-chat__msg is-sys">Say hi from the stands…</li>
                    )}
                    {galleryChat
                      .filter((m) => m.channel === "gallery")
                      .slice(-12)
                      .map((m) => (
                      <li key={m.id} className="cc-chat__msg is-gallery">
                        <span className="cc-chat__who">{m.fromLabel || m.fromSeat}</span>
                        {m.body}
                      </li>
                    ))}
                  </ul>
                  <div className="cc-join-row">
                    <input
                      className="cc-join-input"
                      value={galleryDraft}
                      onChange={(e) => setGalleryDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void sendGallery();
                      }}
                      placeholder={`${guestName ?? "Guest"} says…`}
                      aria-label="Gallery chat"
                    />
                    <button type="button" className="cc-btn cc-btn--spell" onClick={() => void sendGallery()}>
                      Send
                    </button>
                  </div>
                </div>
              )}
              <button type="button" className="cc-btn" onClick={backLobby}>
                Leave to lobby
              </button>
            </>
          )}

          <p className="cc-log" role="status">
            {log}
          </p>
        </aside>

        <section className="cc-pane cc-pane--center" aria-label="Board">
          <span className="cc-pane__label">B · BOARD</span>
          {phase !== "play" ? (
            <div className="cc-board-placeholder" aria-hidden="true">
              <p>Board opens encrypted and ready.</p>
            </div>
          ) : (
            <div
              className={`cc-board-wrap ${
                (liveView ? liveView.peekLeft > 0 : state.peekLeft.player > 0) ? "is-peeking" : ""
              } ${boardPrivate ? "is-private" : ""} ${watching && assembleReveal ? "is-assembling" : ""} ${
                myTurn ? "is-my-turn" : ""
              }`}
            >
              <div className="cc-board-stage">
                <div
                  className={`cc-turn cc-turn--board is-${watching ? "watch" : myTurn ? "you" : liveWinner ? "over" : "wait"}`}
                  role="status"
                  aria-live="polite"
                >
                  {myTurn ? (
                    <>
                      <span className="cc-turn__pulse" aria-hidden="true" />
                      <strong>Your turn</strong>
                      <span className="cc-turn__hint"> — tap a Gold piece, then a glow</span>
                    </>
                  ) : vsCpu && !liveWinner && !watching ? (
                    <>
                      <strong>Computer’s turn</strong>
                      <span className="cc-turn__hint"> — wait for Gray to move</span>
                    </>
                  ) : (
                    turnText
                  )}
                </div>
                <div
                  className={`cc-board ${
                    (liveView ? liveView.peekLeft > 0 : state.peekLeft.player > 0) ? "is-peeking" : ""
                  } ${boardPrivate ? "is-private" : ""} ${watching && assembleReveal ? "is-assembling" : ""}`}
                  role="grid"
                  aria-label="Checkers board"
                >
                  {Array.from({ length: ciphercheck.CELLS }, (_, i) => {
                    const row = (i / ciphercheck.BOARD) | 0;
                    const col = i % ciphercheck.BOARD;
                    const dark = ciphercheck.isDark(row, col);
                    const cell = board[i] ?? 0;
                    const trail =
                      liveView && liveView.peekLeft > 0
                        ? liveView.peekCells ?? []
                        : state.peekLeft.player > 0
                          ? state.peekCells.player ?? []
                          : [];
                    const peekGlow = !watching && trail.includes(i);
                    const placing = Boolean(watching && assembleReveal && assembleReveal.has(i));
                    const waiting = Boolean(watching && assembleReveal && !assembleReveal.has(i));
                    return (
                      <button
                        key={i}
                        type="button"
                        className={[
                          "cc-cell",
                          dark ? "is-dark" : "is-light",
                          selected === i ? "is-sel" : "",
                          targets.has(i) ? "is-target" : "",
                          peekGlow ? "is-peek" : "",
                          placing ? "is-placing" : "",
                          waiting ? "is-waiting-place" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        disabled={watching || !dark || busy || !!liveWinner || !myTurn}
                        onClick={() => void onCell(i)}
                        aria-label={`Square ${row + 1},${col + 1}`}
                      >
                        {cell > 0 ? (
                          <span className={`${pieceClass(cell)}${peekGlow ? " is-peek-piece" : ""}`} />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                {watching && watchEmpty && assembleDone && (
                  <div className="cc-board-empty" role="status">
                    No games are available
                  </div>
                )}
                {endSplash && (
                  <button
                    type="button"
                    className={`cc-end-splash is-${endSplash.kind}`}
                    onClick={() => setEndSplashDismissed(true)}
                    aria-label={`${endSplash.title}. Tap to dismiss.`}
                  >
                    <img
                      className="cc-end-splash__art"
                      src={endSplash.kind === "win" ? "/pooker/win.jpg" : "/pooker/lose.jpg"}
                      alt=""
                    />
                    <strong className="cc-end-splash__title">{endSplash.title}</strong>
                    <span className="cc-end-splash__sub">{endSplash.sub}</span>
                    <span className="cc-end-splash__hint">Tap to dismiss</span>
                  </button>
                )}
              </div>
              <div className="cc-legend">
                <span>{watching ? "Gold = P1" : "Gold = you"}</span>
                <span>{watching ? "Gray = P2 (full bird’s-eye)" : "Gray = enemy (only when visible)"}</span>
                <span>
                  {watching
                    ? assembleReveal
                      ? "🐦 Board assembling…"
                      : watchEmpty
                        ? "🐦 No active table"
                        : `🐦 ${guestName ?? "Guest"} · ${watchModeLabel ?? "live"}`
                    : "Empty dark = empty or hidden"}
                </span>
                {(liveView ? liveView.peekLeft > 0 : state.peekLeft.player > 0) && (
                  <span className="cc-legend__glow">Yellow = their last move cells</span>
                )}
                {boardPrivate && <span className="cc-legend__glow">Private · encrypted</span>}
              </div>
            </div>
          )}
        </section>

        {phase === "play" && (
          <aside className="cc-pane cc-pane--right" aria-label="Captures">
            <span className="cc-pane__label">C · CAPTURES</span>
            <h2 className="cc-pane__title">Taken</h2>
            <div className="cc-caps" role="status">
              <div className="cc-caps__row">
                <div className="cc-caps__head">
                  <strong>Gray taken</strong>
                  <span>{grayCaps}</span>
                </div>
                <p className="cc-caps__hint">Gold captured these</p>
                <div className="cc-caps__tray" aria-label={`${grayCaps} gray pieces captured`}>
                  {grayCaps === 0 ? (
                    <span className="cc-caps__empty">None yet</span>
                  ) : (
                    Array.from({ length: grayCaps }, (_, i) => (
                      <span key={`g-${i}`} className="cc-piece is-enemy cc-caps__piece" />
                    ))
                  )}
                </div>
              </div>
              <div className="cc-caps__row">
                <div className="cc-caps__head">
                  <strong>Gold taken</strong>
                  <span>{goldCaps}</span>
                </div>
                <p className="cc-caps__hint">{watching ? "Gray captured these" : vsCpu ? "Computer captured these" : "Opponent captured these"}</p>
                <div className="cc-caps__tray" aria-label={`${goldCaps} gold pieces captured`}>
                  {goldCaps === 0 ? (
                    <span className="cc-caps__empty">None yet</span>
                  ) : (
                    Array.from({ length: goldCaps }, (_, i) => (
                      <span key={`y-${i}`} className="cc-piece is-you cc-caps__piece" />
                    ))
                  )}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
