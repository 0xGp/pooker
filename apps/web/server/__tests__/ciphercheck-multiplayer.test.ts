import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exportPrivateKey, registerDevice } from "../cc-identity";
import { enqueueRandom, pairWaitingPlayers, workerTick } from "../cc-matchmaking";
import {
  applySeatMove,
  castPeek,
  createMatch,
  getMatchView,
  joinMatch,
  listChat,
  postChat,
  queueStake,
  watchRandomLive,
} from "../ciphercheck-match";
import { closeDb, openDb } from "../db";

describe("Ciphercheck multiplayer backend", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "cc-mp-"));
    openDb(join(dir, "test.sqlite"));
  });

  afterEach(() => {
    closeDb();
    rmSync(dir, { recursive: true, force: true });
  });

  function register(name: string) {
    const r = registerDevice(name);
    expect(r.ok).toBe(true);
    if (!r.ok) throw new Error("register failed");
    return r;
  }

  it("registers a device wallet and exports the key", () => {
    const a = register("GoldFox");
    expect(a.address.startsWith("0x")).toBe(true);
    expect(a.privateKey.startsWith("0x")).toBe(true);
    const exp = exportPrivateKey(a.deviceId, a.deviceSecret);
    expect(exp.ok).toBe(true);
    if (exp.ok) {
      expect(exp.privateKey).toBe(a.privateKey);
      expect(exp.address).toBe(a.address);
    }
  });

  it("plays vs computer (dev wallet) and peeks", () => {
    const a = register("Solo");
    const created = createMatch({
      mode: "cpu",
      deviceId: a.deviceId,
      deviceSecret: a.deviceSecret,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.status).toBe("active");
    expect(created.devWallet?.displayName).toBe("Computer");
    expect(created.devWallet?.address.startsWith("0x")).toBe(true);

    const view = getMatchView(created.matchId, created.seatToken);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.role).toBe("p1");
    expect(view.cells.length).toBe(64);
    expect(view.legalMoves.length).toBeGreaterThan(0);

    const quiet = view.legalMoves.find((m) => m.capture === null) ?? view.legalMoves[0]!;
    const after = applySeatMove({
      matchId: created.matchId,
      seatToken: created.seatToken,
      from: quiet.from,
      to: quiet.to,
      capture: quiet.capture,
    });
    expect(after.ok).toBe(true);
    if (!after.ok || !after.view.ok) return;
    // CPU should have replied — Peek needs their last move trail
    expect(after.view.moveN).toBeGreaterThanOrEqual(1);

    const peek = castPeek({ matchId: created.matchId, seatToken: created.seatToken });
    expect(peek.ok).toBe(true);
    if (!peek.ok) return;
  });

  it("runs PvP with bird's-eye guest (full board), gallery chat, whisper privacy, stake", () => {
    const p1 = register("Amber");
    const p2 = register("Slate");
    const guest = register("Watcher");

    const created = createMatch({
      mode: "pvp",
      deviceId: p1.deviceId,
      deviceSecret: p1.deviceSecret,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const joined = joinMatch({
      matchId: created.matchId,
      as: "p2",
      deviceId: p2.deviceId,
      deviceSecret: p2.deviceSecret,
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    const watch = joinMatch({
      matchId: created.matchId,
      as: "guest",
      deviceId: guest.deviceId,
      deviceSecret: guest.deviceSecret,
    });
    expect(watch.ok).toBe(true);
    if (!watch.ok) return;
    expect(watch.guestNo).toBe(1);
    expect(watch.displayName).toBe("Guest #1");

    const gView = getMatchView(created.matchId, watch.seatToken);
    expect(gView.ok).toBe(true);
    if (!gView.ok) return;
    // Bird's eye: full board visible from the opening
    expect(gView.cells.some((c) => c !== 0)).toBe(true);
    expect(gView.cells.filter((c) => c === 1 || c === 2).length).toBe(12);
    expect(gView.cells.filter((c) => c === 3 || c === 4).length).toBe(12);
    expect(gView.legalMoves).toEqual([]);
    expect(gView.guestNo).toBe(1);
    expect(gView.watcherCount).toBe(1);
    expect(gView.watchersOnline).toBe(1);

    const guestTable = postChat({
      matchId: created.matchId,
      seatToken: watch.seatToken,
      channel: "table",
      body: "hello from stands",
    });
    expect(guestTable.ok).toBe(false);

    const gallery = postChat({
      matchId: created.matchId,
      seatToken: watch.seatToken,
      channel: "gallery",
      body: "nice jump from the stands",
    });
    expect(gallery.ok).toBe(true);

    const table = postChat({
      matchId: created.matchId,
      seatToken: created.seatToken,
      channel: "table",
      body: "gg gl",
    });
    expect(table.ok).toBe(true);

    const whisper = postChat({
      matchId: created.matchId,
      seatToken: created.seatToken,
      channel: "whisper",
      body: "stacked left bluff",
      toSeat: "p2",
    });
    expect(whisper.ok).toBe(true);

    const guestChat = listChat(created.matchId, watch.seatToken);
    expect(guestChat.ok).toBe(true);
    if (guestChat.ok) {
      expect(guestChat.messages.some((m) => m.body === "gg gl")).toBe(true);
      const galleryMsg = guestChat.messages.find((m) => m.body.includes("nice jump"));
      expect(galleryMsg?.fromSeat).toBe("guest#1");
      expect(galleryMsg?.fromLabel).toBe("Guest #1");
      expect(guestChat.messages.some((m) => m.body.includes("bluff"))).toBe(false);
    }

    const p2Chat = listChat(created.matchId, joined.seatToken);
    expect(p2Chat.ok).toBe(true);
    if (p2Chat.ok) {
      expect(p2Chat.messages.some((m) => m.body.includes("bluff"))).toBe(true);
      // Players never see gallery / virtual-room chat
      expect(p2Chat.messages.some((m) => m.body.includes("nice jump"))).toBe(false);
    }

    const p1View = getMatchView(created.matchId, created.seatToken);
    expect(p1View.ok).toBe(true);
    if (p1View.ok) {
      expect(p1View.watcherCount).toBe(1);
      expect(p1View.watchersOnline).toBeGreaterThanOrEqual(1);
    }

    const stake = queueStake({
      matchId: created.matchId,
      seatToken: watch.seatToken,
      pick: "player",
      amountMock: 50,
    });
    expect(stake.ok).toBe(true);

    // P1 moves
    const v1 = getMatchView(created.matchId, created.seatToken);
    expect(v1.ok).toBe(true);
    if (!v1.ok) return;
    const m = v1.legalMoves[0]!;
    const moved = applySeatMove({
      matchId: created.matchId,
      seatToken: created.seatToken,
      from: m.from,
      to: m.to,
      capture: m.capture,
    });
    expect(moved.ok).toBe(true);
  });

  it("matchmakes two random players online", () => {
    const a = register("RandA");
    const b = register("RandB");

    const qa = enqueueRandom(a.deviceId, a.deviceSecret);
    expect(qa.ok).toBe(true);
    if (!qa.ok) return;
    expect(qa.status).toBe("waiting");

    const qb = enqueueRandom(b.deviceId, b.deviceSecret);
    expect(qb.ok).toBe(true);
    if (!qb.ok) return;

    // Second join opportunistic-pairs; otherwise force a worker tick
    if (qb.status !== "matched") {
      expect(pairWaitingPlayers()).toBeGreaterThanOrEqual(1);
      expect(workerTick().paired).toBeGreaterThanOrEqual(0);
    }

    const matched =
      qb.status === "matched"
        ? qb
        : enqueueRandom(b.deviceId, b.deviceSecret);
    expect(matched.ok).toBe(true);
    if (!matched.ok) return;
    expect(matched.status).toBe("matched");
    expect(matched.matchId).toBeTruthy();
    expect(matched.seatToken).toBeTruthy();

    const view = getMatchView(matched.matchId!, matched.seatToken!);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    expect(view.mode).toBe("pvp");
    expect(view.status).toBe("active");
    expect(view.seats.filter((s) => !s.isCpu)).toHaveLength(2);
    expect(typeof view.seatSeed).toBe("number");
  });

  it("assigns unique Guest #N, reuses identity, and updates bird's-eye board after moves", () => {
    const host = register("HostLive");
    const g1 = register("EyeOne");
    const g2 = register("EyeTwo");
    const created = createMatch({
      mode: "cpu",
      deviceId: host.deviceId,
      deviceSecret: host.deviceSecret,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const a = joinMatch({
      matchId: created.matchId,
      as: "guest",
      deviceId: g1.deviceId,
      deviceSecret: g1.deviceSecret,
    });
    const b = joinMatch({
      matchId: created.matchId,
      as: "guest",
      deviceId: g2.deviceId,
      deviceSecret: g2.deviceSecret,
    });
    expect(a.ok && a.guestNo === 1 && a.displayName === "Guest #1").toBe(true);
    expect(b.ok && b.guestNo === 2 && b.displayName === "Guest #2").toBe(true);
    if (!a.ok || !b.ok) return;

    const rejoin = joinMatch({
      matchId: created.matchId,
      as: "guest",
      deviceId: g1.deviceId,
      deviceSecret: g1.deviceSecret,
    });
    expect(rejoin.ok && rejoin.guestNo === 1 && rejoin.displayName === "Guest #1").toBe(true);
    if (!rejoin.ok) return;

    postChat({
      matchId: created.matchId,
      seatToken: rejoin.seatToken,
      channel: "gallery",
      body: "from one",
    });
    postChat({
      matchId: created.matchId,
      seatToken: b.seatToken,
      channel: "gallery",
      body: "from two",
    });
    const chat = listChat(created.matchId, b.seatToken);
    expect(chat.ok).toBe(true);
    if (chat.ok) {
      expect(chat.messages.find((m) => m.body === "from one")?.fromLabel).toBe("Guest #1");
      expect(chat.messages.find((m) => m.body === "from two")?.fromLabel).toBe("Guest #2");
    }

    const before = getMatchView(created.matchId, rejoin.seatToken);
    expect(before.ok).toBe(true);
    if (!before.ok) return;
    const hostView = getMatchView(created.matchId, created.seatToken);
    expect(hostView.ok).toBe(true);
    if (!hostView.ok) return;
    const mv = hostView.legalMoves[0]!;
    const moved = applySeatMove({
      matchId: created.matchId,
      seatToken: created.seatToken,
      from: mv.from,
      to: mv.to,
      capture: mv.capture,
    });
    expect(moved.ok).toBe(true);

    const after = getMatchView(created.matchId, rejoin.seatToken);
    expect(after.ok).toBe(true);
    if (!after.ok) return;
    expect(after.moveN).toBeGreaterThan(before.moveN);
    expect(after.cells.join(",")).not.toBe(before.cells.join(","));

    const random = watchRandomLive({ deviceId: g2.deviceId, deviceSecret: g2.deviceSecret });
    expect(random.ok).toBe(true);
    if (random.ok) {
      expect(random.guestNo).toBe(2);
      expect(random.displayName).toBe("Guest #2");
      expect(random.mode).toBe("cpu");
      // Hottest table with watchers — same match gallery for both guests
      expect(random.matchId).toBe(created.matchId);
    }

    const shared = listChat(created.matchId, rejoin.seatToken);
    expect(shared.ok).toBe(true);
    if (shared.ok) {
      expect(shared.messages.filter((m) => m.channel === "gallery").length).toBeGreaterThanOrEqual(2);
    }
  });

  it("rejects guest moves and peeks", () => {
    const host = register("Host");
    const guest = register("Nope");
    const created = createMatch({
      mode: "pvp",
      deviceId: host.deviceId,
      deviceSecret: host.deviceSecret,
    });
    if (!created.ok) return;
    const watch = joinMatch({
      matchId: created.matchId,
      as: "guest",
      deviceId: guest.deviceId,
      deviceSecret: guest.deviceSecret,
    });
    if (!watch.ok) return;
    const bad = applySeatMove({
      matchId: created.matchId,
      seatToken: watch.seatToken,
      from: 0,
      to: 1,
      capture: null,
    });
    expect(bad.ok).toBe(false);
    const peek = castPeek({ matchId: created.matchId, seatToken: watch.seatToken });
    expect(peek.ok).toBe(false);
  });

  it("maps guests only to active cpu/pvp and 404s when none", () => {
    const guest = register("IdleGuest");
    const empty = watchRandomLive({ deviceId: guest.deviceId, deviceSecret: guest.deviceSecret });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.status).toBe(404);
      expect(empty.error.toLowerCase()).toContain("no active");
    }

    const host = register("LobbyOnly");
    const lobby = createMatch({
      mode: "pvp",
      deviceId: host.deviceId,
      deviceSecret: host.deviceSecret,
    });
    expect(lobby.ok).toBe(true);
    if (!lobby.ok) return;
    expect(lobby.status).toBe("lobby");
    const stillEmpty = watchRandomLive({ deviceId: guest.deviceId, deviceSecret: guest.deviceSecret });
    expect(stillEmpty.ok).toBe(false);

    const solo = register("CpuHost");
    const cpu = createMatch({
      mode: "cpu",
      deviceId: solo.deviceId,
      deviceSecret: solo.deviceSecret,
    });
    expect(cpu.ok).toBe(true);
    if (!cpu.ok) return;
    const joined = watchRandomLive({ deviceId: guest.deviceId, deviceSecret: guest.deviceSecret });
    expect(joined.ok).toBe(true);
    if (joined.ok) {
      expect(joined.mode).toBe("cpu");
      expect(joined.matchId).toBe(cpu.matchId);
    }
  });
});
