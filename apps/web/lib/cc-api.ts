const DEVICE_KEY = "cc.device.v1";

/** One device identity per browser (survives reload). New device = new browser/profile. */
function store(): Storage {
  if (typeof window === "undefined") throw new Error("No window");
  return window.localStorage;
}

export type DeviceSession = {
  deviceId: string;
  deviceSecret: string;
  displayName: string;
  address: string;
  privateKey: string;
};

export type MatchView = {
  matchId: string;
  mode: "pvp" | "cpu";
  status: "lobby" | "active" | "finished";
  role: "p1" | "p2" | "guest";
  turn: "player" | "cpu";
  winner: "player" | "cpu" | "draw" | null;
  mustContinue: number | null;
  moveN: number;
  cells: number[];
  legalMoves: Array<{ from: number; to: number; capture: number | null }>;
  peekLeft: number;
  /** Enemy last-move trail cells to yellow-glow (from / to / capture). */
  peekCells: number[];
  lastGlimpse: "player" | "cpu" | null;
  glimpseCost: number;
  seats: Array<{
    role: string;
    displayName: string;
    isCpu: boolean;
    deviceId: string | null;
    guestNo: number | null;
    online: boolean;
  }>;
  notify: string | null;
  seatSeed: number | null;
  guestNo: number | null;
  displayName: string;
  watcherCount: number;
  watchersOnline: number;
  /** Gold pieces removed from the board (taken by Gray). */
  capsGold: number;
  /** Gray pieces removed from the board (taken by Gold). */
  capsGray: number;
  /** True once the opponent has completed at least one move (Peek is valid). */
  canPeek?: boolean;
};

export type ChatMessage = {
  id: number;
  channel: "table" | "whisper" | "gallery";
  fromSeat: string;
  fromLabel: string;
  toSeat: string | null;
  body: string;
  createdAt: string;
};

function headers(device?: DeviceSession | null, seatToken?: string | null): HeadersInit {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (device) {
    h["x-device-id"] = device.deviceId;
    h["x-device-secret"] = device.deviceSecret;
  }
  if (seatToken) h["x-seat-token"] = seatToken;
  return h;
}

async function read<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: (T & { error?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as T & { error?: string }) : null;
  } catch {
    throw new Error(text.trim() || `HTTP ${res.status}`);
  }
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  if (!data) throw new Error(`HTTP ${res.status}`);
  return data;
}

export function loadDevice(): DeviceSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = store().getItem(DEVICE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DeviceSession;
  } catch {
    return null;
  }
}

export function saveDevice(session: DeviceSession): void {
  store().setItem(DEVICE_KEY, JSON.stringify(session));
}

export function clearDevice(): void {
  store().removeItem(DEVICE_KEY);
}

export async function registerDevice(displayName: string): Promise<DeviceSession> {
  const data = await read<{
    deviceId: string;
    deviceSecret: string;
    displayName: string;
    address: string;
    privateKey: string;
  }>(
    await fetch("/api/ciphercheck/device/register", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ displayName }),
    }),
  );
  const session: DeviceSession = {
    deviceId: data.deviceId,
    deviceSecret: data.deviceSecret,
    displayName: data.displayName,
    address: data.address,
    privateKey: data.privateKey,
  };
  saveDevice(session);
  return session;
}

export async function exportKey(device: DeviceSession): Promise<{ address: string; privateKey: string }> {
  return read(
    await fetch("/api/ciphercheck/device/export", {
      method: "POST",
      headers: headers(device),
    }),
  );
}

export async function createMatch(
  device: DeviceSession,
  mode: "pvp" | "cpu",
): Promise<{ matchId: string; seatToken: string; role: string; status: string; devWallet?: { address: string; displayName: string } }> {
  return read(
    await fetch("/api/ciphercheck/matches", {
      method: "POST",
      headers: headers(device),
      body: JSON.stringify({ mode }),
    }),
  );
}

export async function joinMatch(
  device: DeviceSession,
  matchId: string,
  as: "p2" | "guest",
): Promise<{ seatToken: string; role: string; status: string }> {
  return read(
    await fetch(`/api/ciphercheck/matches/${matchId}/join`, {
      method: "POST",
      headers: headers(device),
      body: JSON.stringify({ as }),
    }),
  );
}

export async function listLiveMatches(): Promise<{
  matches: Array<{ matchId: string; mode: string; status: string; moveN: number; turn: string }>;
}> {
  return read(await fetch("/api/ciphercheck/live"));
}

/** Join a random live table as guest — bird’s-eye both armies + gallery chat. */
export async function watchRandomLive(
  device: DeviceSession,
): Promise<{
  matchId: string;
  seatToken: string;
  role: string;
  status: string;
  guestNo: number;
  displayName: string;
  mode: "pvp" | "cpu";
}> {
  return read(
    await fetch("/api/ciphercheck/live", {
      method: "POST",
      headers: headers(device),
      body: JSON.stringify({ action: "watch" }),
    }),
  );
}

/** Live SSE pulses for match + chat (fallback: poll getView / listChat). */
export function openMatchEvents(
  matchId: string,
  seatToken: string,
  onEvent: (data: { type: string; matchId?: string; moveN?: number; messageId?: number }) => void,
): () => void {
  const url = `/api/ciphercheck/matches/${matchId}/events?seatToken=${encodeURIComponent(seatToken)}`;
  const es = new EventSource(url);
  es.onmessage = (ev) => {
    try {
      onEvent(JSON.parse(ev.data) as { type: string; matchId?: string; moveN?: number; messageId?: number });
    } catch {
      /* ignore malformed */
    }
  };
  es.onerror = () => {
    // Browser will retry EventSource; polling covers gaps.
  };
  return () => es.close();
}

export async function getView(matchId: string, seatToken: string): Promise<MatchView> {
  return read(
    await fetch(`/api/ciphercheck/matches/${matchId}`, {
      headers: headers(null, seatToken),
    }),
  );
}

export async function playMove(
  matchId: string,
  seatToken: string,
  move: { from: number; to: number; capture: number | null },
): Promise<MatchView> {
  return read(
    await fetch(`/api/ciphercheck/matches/${matchId}/move`, {
      method: "POST",
      headers: headers(null, seatToken),
      body: JSON.stringify(move),
    }),
  );
}

export async function peek(matchId: string, seatToken: string): Promise<MatchView & { cost: number; peekNotify: string }> {
  return read(
    await fetch(`/api/ciphercheck/matches/${matchId}/peek`, {
      method: "POST",
      headers: headers(null, seatToken),
    }),
  );
}

export async function joinQueue(device: DeviceSession): Promise<{
  status: "waiting" | "matched";
  matchId?: string;
  seatToken?: string;
  role?: string;
}> {
  return read(
    await fetch("/api/ciphercheck/queue", {
      method: "POST",
      headers: headers(device),
      body: JSON.stringify({ action: "join" }),
    }),
  );
}

export async function cancelQueue(device: DeviceSession): Promise<void> {
  await read(
    await fetch("/api/ciphercheck/queue", {
      method: "POST",
      headers: headers(device),
      body: JSON.stringify({ action: "cancel" }),
    }),
  );
}

export async function listChat(matchId: string, seatToken: string, after = 0): Promise<{ messages: ChatMessage[] }> {
  return read(
    await fetch(`/api/ciphercheck/matches/${matchId}/chat?after=${after}`, {
      headers: headers(null, seatToken),
    }),
  );
}

export async function sendChat(
  matchId: string,
  seatToken: string,
  channel: "table" | "whisper" | "gallery",
  body: string,
  toSeat?: "p1" | "p2",
): Promise<{ messageId: number }> {
  return read(
    await fetch(`/api/ciphercheck/matches/${matchId}/chat`, {
      method: "POST",
      headers: headers(null, seatToken),
      body: JSON.stringify({ channel, body, toSeat }),
    }),
  );
}

export async function queueStake(
  matchId: string,
  seatToken: string,
  pick: "player" | "cpu",
  amountMock: number,
): Promise<{ intentId: string }> {
  return read(
    await fetch(`/api/ciphercheck/matches/${matchId}/stake`, {
      method: "POST",
      headers: headers(null, seatToken),
      body: JSON.stringify({ pick, amountMock }),
    }),
  );
}
