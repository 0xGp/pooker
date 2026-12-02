"use client";

import "./ciphercheck.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ciphercheck } from "@skill-arena/engine";
import type { Address } from "viem";
import { zeroAddress } from "viem";
import {
  connectPookerWallet,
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
  restoreManagedPookerWallet,
  submitSealedBatches,
  useSystemPookerWallet,
  visionCellIndexes,
  warmPookerFhe,
} from "../../lib/pooker-fhe";
import {
  registerDevice,
  loadDevice,
  watchRandomLive,
  getView,
  listChat,
  sendChat,
  type DeviceSession,
  type MatchView,
  type ChatMessage,
} from "../../lib/cc-api";
import { humanError } from "../../lib/human-error";
import { useSound } from "../SoundProvider";

type ToastKind = "info" | "ok" | "warn" | "err";
type Toast = { id: number; kind: ToastKind; text: string };

type Phase = "lobby" | "waiting" | "sealing" | "play";
type PlayKind = "practice" | "solo" | "open" | "friend" | "watch";
type WalletKind = "none" | "injected" | "system";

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

export function PookerConfidential() {
  const { muted, toggleMuted, sfx } = useSound();
  const chainReady = pookerConfigured();
  const cancelWait = useRef(false);

  const [howOpen, setHowOpen] = useState(true);
  const [howStep, setHowStep] = useState(0);
  const [modesOpen, setModesOpen] = useState(false);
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
  const [match, setMatch] = useState(() => ciphercheck.CiphercheckMatch.start());
  const [tick, setTick] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [bank, setBank] = useState(100);
  const [log, setLog] = useState(
    chainReady
      ? "Connect wallet, then pick how you want to play on-chain."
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
  const [watchMatchId, setWatchMatchId] = useState<string | null>(null);
  const [watchSeat, setWatchSeat] = useState<string | null>(null);
  const [watchView, setWatchView] = useState<MatchView | null>(null);
  const [galleryDraft, setGalleryDraft] = useState("");
  const [galleryChat, setGalleryChat] = useState<ChatMessage[]>([]);

  const state = useMemo(() => {
    void tick;
    return match.state;
  }, [match, tick]);

  const fog = useMemo(() => {
    void tick;
    return match.visibleFor("player");
  }, [match, tick]);

  const watching = playKind === "watch";
  const board = watching && watchView ? watchView.cells : painted ?? Array.from(fog);

  const moves = useMemo(() => {
    void tick;
    return match.movesFor("player");
  }, [match, tick]);

  const targets = useMemo(() => {
    if (selected === null) return new Set<number>();
    return new Set(moves.filter((m) => m.from === selected).map((m) => m.to));
  }, [moves, selected]);

  const youCount = board.filter((c) => c === 1 || c === 2).length;
  const seenEnemy = board.filter((c) => c === 3 || c === 4).length;
  const vsCpu = playKind === "practice" || playKind === "solo";
  const myTurn = !watching && state.turn === "player" && !state.winner;
  const turnText = state.winner
    ? state.winner === "player"
      ? "You win — every Gray piece is gone"
      : state.winner === "draw"
        ? "Draw"
        : vsCpu
          ? "Computer wins"
          : "Opponent wins"
    : watching
      ? watchView?.winner
        ? "Match over — bird’s-eye watch"
        : `Bird’s-eye watch · ${watchView?.turn === "player" ? "Gold" : "Gray"} to play`
      : myTurn
        ? "Your turn — tap a Gold piece, then a glow"
        : vsCpu
          ? "Computer’s turn"
          : "Waiting — opponent’s turn";

  const refreshPaint = useCallback(
    async (m: ciphercheck.CiphercheckMatch, chainId: bigint | null, useFhe: boolean) => {
      const fogged = m.visibleFor("player");
      if (!useFhe || chainId === null) {
        setPainted(Array.from(fogged));
        return;
      }
      const cells = visionCellIndexes(m.state.cells, fogged);
      try {
        await openVisionBatch(account!, chainId, cells);
      } catch {
        // vision may already be open
      }
      const decrypted = await decryptAllowedCells(chainId, cells);
      const next = new Array(ciphercheck.CELLS).fill(0);
      for (const [i, v] of Object.entries(decrypted)) next[Number(i)] = v;
      for (let i = 0; i < fogged.length; i++) {
        if ((fogged[i] === 1 || fogged[i] === 2) && next[i] === 0) next[i] = fogged[i]!;
        if ((fogged[i] === 3 || fogged[i] === 4) && next[i] === 0) next[i] = fogged[i]!;
      }
      setPainted(next);
    },
    [account],
  );

  const requireWallet = (): Address | null => {
    if (!chainReady) {
      setLog("Deploy Pooker.sol and set NEXT_PUBLIC_POOKER_ADDRESS in .env.local");
      return null;
    }
    if (!account) {
      setLog("Connect a wallet or let the system create one first.");
      return null;
    }
    return account;
  };

  /** Silent Sepolia top-up from server deployer key (system wallets). */
  const prepGas = async (wallet: Address, kind: WalletKind) => {
    if (kind !== "system") return;
    setSealProgress("Preparing wallet…");
    setLog("Preparing your wallet for on-chain play…");
    const { funded, balance } = await ensurePookerGasSponsored(wallet);
    if (funded) {
      setLog(`Wallet ready · balance ${balance ?? "ok"} ETH. Starting encrypted match…`);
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
      setLog(`System wallet ${shortAddr(restored)} ready.`);
      void warmPookerFhe().catch(() => undefined);
      return;
    }
    const device = loadDevice();
    if (device?.privateKey?.startsWith("0x")) {
      void useSystemPookerWallet(device.privateKey as `0x${string}`).then((addr) => {
        setAccount(addr);
        setWalletKind("system");
        setLog(`System wallet ${shortAddr(addr)} ready from your device.`);
        void warmPookerFhe().catch(() => undefined);
      });
    }
  }, []);

  const onConnect = async () => {
    setBusy(true);
    try {
      const addr = await connectPookerWallet();
      setAccount(addr);
      setWalletKind("injected");
      setLog(`Wallet ${shortAddr(addr)} · MetaMask · Sepolia. Choose a table.`);
      void warmPookerFhe();
      sfx.play("start");
    } catch (e) {
      fail(e, "Connect failed");
    } finally {
      setBusy(false);
    }
  };

  /** App creates + stores a wallet in this browser (no MetaMask), then silent gas top-up. */
  const onSystemWallet = async () => {
    setBusy(true);
    try {
      let addr: Address;
      try {
        const d = await registerDevice(`Pooker${Math.floor(Math.random() * 900 + 100)}`);
        setDevice(d);
        addr = await useSystemPookerWallet(d.privateKey as `0x${string}`);
      } catch {
        addr = await useSystemPookerWallet();
      }
      setAccount(addr);
      setWalletKind("system");
      setLog(`System wallet ${shortAddr(addr)} ready. Preparing gas…`);
      try {
        const [{ funded, balance }] = await Promise.all([
          ensurePookerGasSponsored(addr),
          warmPookerFhe().catch(() => undefined),
        ]);
        const msg = funded
          ? `System wallet ${shortAddr(addr)} ready with gas · ${balance} ETH. Choose a table.`
          : `System wallet ${shortAddr(addr)} ready · ${balance ?? "balance ok"}. Choose a table.`;
        setLog(msg);
        pushToast(msg, "ok");
      } catch (gasErr) {
        fail(gasErr, "Wallet ready, but gas top-up failed.");
      }
      sfx.play("start");
    } catch (e) {
      fail(e, "Could not create wallet");
    } finally {
      setBusy(false);
    }
  };

  const startLocal = () => {
    cancelWait.current = true;
    const m = ciphercheck.CiphercheckMatch.start();
    setMatch(m);
    setTick((t) => t + 1);
    setSelected(null);
    setChainMatchId(null);
    setFheLive(false);
    setBoardPrivate(false);
    setPlayKind("practice");
    setWatchMatchId(null);
    setWatchSeat(null);
    setWatchView(null);
    setPainted(Array.from(m.visibleFor("player")));
    setBank(100);
    setPhase("play");
    setLog("Practice game. Far Gray pieces stay hidden until you get close — or Peek.");
    sfx.play("start");
  };

  /** Bird’s-eye guest: join a random live SQLite match, see both armies, gallery chat. */
  const startWatchRandom = async () => {
    setBusy(true);
    setModesOpen(false);
    try {
      let d = device ?? loadDevice();
      if (!d) {
        d = await registerDevice(`Watch${Math.floor(Math.random() * 900 + 100)}`);
        setDevice(d);
      }
      const w = await watchRandomLive(d);
      setWatchMatchId(w.matchId);
      setWatchSeat(w.seatToken);
      setPlayKind("watch");
      setFheLive(false);
      setBoardPrivate(false);
      setChainMatchId(null);
      setSelected(null);
      const view = await getView(w.matchId, w.seatToken);
      setWatchView(view);
      setPainted(view.cells);
      const chat = await listChat(w.matchId, w.seatToken);
      setGalleryChat(chat.messages);
      setPhase("play");
      setLog(`Bird’s-eye watch · match ${w.matchId.slice(0, 8)}… Both armies visible. Gallery chat is watchers-only.`);
      pushToast("Joined as guest — bird’s-eye watch on a live table.", "ok");
      sfx.play("start");
    } catch (e) {
      fail(e, "No live match to watch right now");
      setModesOpen(true);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!watching || !watchMatchId || !watchSeat) return;
    let dead = false;
    const tickWatch = async () => {
      try {
        const view = await getView(watchMatchId, watchSeat);
        if (dead) return;
        setWatchView(view);
        setPainted(view.cells);
        const chat = await listChat(watchMatchId, watchSeat);
        if (!dead) setGalleryChat(chat.messages);
      } catch {
        // keep last view
      }
    };
    const id = window.setInterval(() => void tickWatch(), 2200);
    return () => {
      dead = true;
      window.clearInterval(id);
    };
  }, [watching, watchMatchId, watchSeat]);

  /** Encrypted vs Computer — lock first, then reveal play UI already private. */
  const startSoloEncrypted = async () => {
    const wallet = requireWallet();
    if (!wallet) return;
    cancelWait.current = true;
    setBusy(true);
    setModesOpen(false);
    setPlayKind("solo");
    setPhase("sealing");
    setBoardPrivate(false);
    setSealPct(5);
    setSealProgress("Preparing wallet…");
    try {
      await prepGas(wallet, walletKind);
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
    const wallet = requireWallet();
    if (!wallet) return;
    cancelWait.current = false;
    setBusy(true);
    setPlayKind("open");
    setBoardPrivate(false);
    try {
      setPhase("sealing");
      await prepGas(wallet, walletKind);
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
    const wallet = requireWallet();
    if (!wallet) return;
    cancelWait.current = false;
    setBusy(true);
    setPlayKind("friend");
    setBoardPrivate(false);
    try {
      setPhase("sealing");
      await prepGas(wallet, walletKind);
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
    const wallet = requireWallet();
    if (!wallet) return;
    const raw = joinInput.trim();
    if (!/^\d+$/.test(raw)) {
      setLog("Enter the match number your friend sent.");
      return;
    }
    const matchId = BigInt(raw);
    cancelWait.current = false;
    setBusy(true);
    setPlayKind("friend");
    setBoardPrivate(false);
    try {
      setPhase("sealing");
      await prepGas(wallet, walletKind);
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
    while (!m.state.winner && m.state.turn === "cpu") {
      const legal = m.movesFor("cpu");
      if (legal.length === 0) break;
      const mv = legal[0]!;
      m.apply(mv, "cpu");
      setTick((t) => t + 1);
      setPainted(Array.from(m.visibleFor("player")));
      // Never block the board — seal CPU moves in the background when live.
      if (useFhe && chainId !== null && account) {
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
    // Local fog only — decrypt stays for setup / Peek, not every CPU tick.
    setPainted(Array.from(m.visibleFor("player")));
  };

  const onCell = async (i: number) => {
    if (!myTurn || busy || state.winner) return;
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
    if (busy || state.winner || state.peekLeft.player > 0) return;
    if (!fheLive && bank < state.glimpseCost) {
      setLog(`Need ${state.glimpseCost} coins to Peek.`);
      return;
    }
    setBusy(true);
    try {
      const { notify, cells } = match.castGlimpse("player");
      if (!fheLive) setBank((b) => b - state.glimpseCost);
      setTick((t) => t + 1);
      setPainted(Array.from(match.visibleFor("player")));
      if (fheLive && chainMatchId !== null && account) {
        setLog("Paying Sepolia Peek fee · opening last-move cells…");
        await peekMoveTrail(account, chainMatchId, cells, state.peekFeeWei);
        try {
          await openVisionBatch(account, chainMatchId, cells);
        } catch {
          // peekMoveTrail already allows
        }
        const decrypted = await decryptAllowedCells(chainMatchId, cells);
        setPainted((prev) => {
          const next = [...(prev ?? Array.from(match.visibleFor("player")))];
          for (const [i, v] of Object.entries(decrypted)) next[Number(i)] = v;
          return next;
        });
      }
      const msg = notify || "Peek on — yellow glow on their last move.";
      setLog(msg);
      pushToast(msg, "ok");
      sfx.play("clear");
    } catch (e) {
      fail(e, "Peek failed");
    } finally {
      setBusy(false);
    }
  };

  const backLobby = () => {
    cancelWait.current = true;
    setPhase("lobby");
    setSelected(null);
    setFheLive(false);
    setBoardPrivate(false);
    setChainMatchId(null);
    setPainted(null);
    setWaitHint("");
    setSealProgress("");
    setWatchMatchId(null);
    setWatchSeat(null);
    setWatchView(null);
    setGalleryChat([]);
    setModesOpen(true);
    setLog(account ? `Wallet ${shortAddr(account)}. Pick encrypted play or practice.` : "Connect wallet to play on-chain.");
  };

  const sendGallery = async () => {
    if (!watchMatchId || !watchSeat || !galleryDraft.trim()) return;
    try {
      await sendChat(watchMatchId, watchSeat, "gallery", galleryDraft.trim());
      setGalleryDraft("");
      const chat = await listChat(watchMatchId, watchSeat);
      setGalleryChat(chat.messages);
    } catch (e) {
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
                ? `${shortAddr(account)} · ${walletKind === "system" ? "system wallet" : "wallet"}`
                : "Hidden checkers · get close to see · pay to Peek"}
          </small>
        </div>
        <div className="cc-header__actions">
          <div className="cc-header__stats">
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
            onClick={() => {
              toggleMuted();
              sfx.unlock();
            }}
          >
            {muted ? "Sound off" : "Sound on"}
          </button>
        </div>
      </header>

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
                // eslint-disable-next-line @next/next/no-img-element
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
                    setModesOpen(true);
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
            <p className="cc-modal__eyebrow">Pick a table</p>
            <h2 id="cc-modes-title" className="cc-modal__title">
              How do you want to play?
            </h2>
            <p className="cc-modal__lead">
              Encrypted tables lock every piece before the board opens. Or join as a guest and bird’s-eye a live match.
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
                <span>Watch a random live match — see both armies. Gallery chat is watchers-only.</span>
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
                <span>Lock all pieces, then play vs Computer on-chain.</span>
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
                  setModesOpen(false);
                  startLocal();
                }}
              >
                <span className="cc-lock-card__tag">Local</span>
                <strong>Practice</strong>
                <span>No chain. Same rules — hidden pieces until contact or Peek.</span>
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

            <button type="button" className="cc-btn" onClick={() => setModesOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      <div className="cc-shell cc-shell--play">
        <aside className="cc-pane cc-pane--left" aria-label="Play">
          <span className="cc-pane__label">A · PLAY</span>
          <h2 className="cc-pane__title">Match</h2>

          {phase === "lobby" && (
            <>
              <div className="cc-spell">
                <strong>Wallet</strong>
                <p>
                  {account
                    ? `${shortAddr(account)} · ${walletKind === "system" ? "system handles this key" : "MetaMask"}`
                    : "Connect MetaMask, or let the system create a wallet for you."}
                </p>
                <div className="cc-join-row">
                  <button type="button" className="cc-btn cc-btn--spell" disabled={busy} onClick={() => void onConnect()}>
                    {walletKind === "injected" && account ? "Reconnect MetaMask" : "Connect wallet"}
                  </button>
                  <button type="button" className="cc-btn" disabled={busy} onClick={() => void onSystemWallet()}>
                    {walletKind === "system" && account ? "New system wallet" : "Let system handle wallet"}
                  </button>
                </div>
              </div>
              <button
                type="button"
                className="cc-btn cc-btn--spell"
                disabled={busy || howOpen}
                onClick={() => setModesOpen(true)}
              >
                Choose table
              </button>
            </>
          )}

          {phase === "play" && (
            <>
              {watching && (
                <div className="cc-ready cc-ready--watch" role="status">
                  <strong>🐦 Bird’s-eye · guest watch</strong>
                  <p>
                    Live match {watchMatchId ? `${watchMatchId.slice(0, 8)}…` : ""}. You see both armies. No moves /
                    Peek — chat in the gallery (players never see it).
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
              <div
                className={`cc-turn is-${watching ? "watch" : myTurn ? "you" : state.winner ? "over" : "wait"}`}
                role="status"
              >
                {turnText}
              </div>
              {!watching && (
                <div className="cc-spell">
                  <strong>Peek last move</strong>
                  <p>
                    {fheLive
                      ? "Pay 0.0005 Sepolia ETH to yellow-glow + decrypt their last move trail (from / to / capture)."
                      : `Spend ${state.glimpseCost} coins to yellow-glow their last move trail for one turn.`}{" "}
                    They get notified.
                  </p>
                  <button
                    type="button"
                    className="cc-btn cc-btn--spell"
                    disabled={
                      busy ||
                      !!state.winner ||
                      state.peekLeft.player > 0 ||
                      (!fheLive && bank < state.glimpseCost) ||
                      !state.lastMove.cpu
                    }
                    onClick={() => void onPeek()}
                  >
                    {state.peekLeft.player > 0
                      ? "Peek is on"
                      : !state.lastMove.cpu
                        ? "Peek (wait for their move)"
                        : fheLive
                          ? "Peek (−0.0005 ETH)"
                          : `Peek (−${state.glimpseCost})`}
                  </button>
                </div>
              )}
              {watching && (
                <div className="cc-spell">
                  <strong>Gallery room</strong>
                  <p>Watchers only — players never see this chat.</p>
                  <ul className="cc-chat__list cc-chat__list--compact">
                    {galleryChat.length === 0 && <li className="cc-chat__msg is-sys">Say hi from the stands…</li>}
                    {galleryChat.slice(-8).map((m) => (
                      <li key={m.id} className="cc-chat__msg is-gallery">
                        <span className="cc-chat__who">Watcher</span>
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
                      placeholder="Gallery chat…"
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
            <div className={`cc-board-wrap ${state.peekLeft.player > 0 ? "is-peeking" : ""} ${boardPrivate ? "is-private" : ""}`}>
              <div className={`cc-turn cc-turn--board is-${myTurn ? "you" : state.winner ? "over" : "wait"}`}>
                {turnText}
              </div>
              <div className="cc-legend">
                <span>{watching ? "Gold = P1" : "Gold = you"}</span>
                <span>{watching ? "Gray = P2 (full bird’s-eye)" : "Gray = enemy (only when visible)"}</span>
                <span>{watching ? "🐦 Guest watch" : "Empty dark = empty or hidden"}</span>
                {boardPrivate && <span className="cc-legend__glow">Private · encrypted</span>}
              </div>
              <div
                className={`cc-board ${state.peekLeft.player > 0 ? "is-peeking" : ""} ${boardPrivate ? "is-private" : ""}`}
                role="grid"
                aria-label="Checkers board"
              >
                {Array.from({ length: ciphercheck.CELLS }, (_, i) => {
                  const row = (i / ciphercheck.BOARD) | 0;
                  const col = i % ciphercheck.BOARD;
                  const dark = ciphercheck.isDark(row, col);
                  const cell = board[i] ?? 0;
                  const peekGlow =
                    state.peekLeft.player > 0 && (state.peekCells.player ?? []).includes(i);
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
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      disabled={!dark || busy || !!state.winner || !myTurn}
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
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
