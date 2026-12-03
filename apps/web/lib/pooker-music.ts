/**
 * Random cool bed music via Audius (no API key — only app_name).
 * Docs: https://docs.audius.co/api/
 */

const APP = "Pooker";
const GENRES = ["Electronic", "Techno", "Trap", "Hip-Hop", "Experimental"] as const;

type AudiusTrack = {
  id: string;
  title: string;
  is_streamable?: boolean;
  user?: { name?: string };
};

type HostCache = { host: string; at: number };

let hostCache: HostCache | null = null;

async function discoveryHost(): Promise<string> {
  const now = Date.now();
  if (hostCache && now - hostCache.at < 10 * 60_000) return hostCache.host;
  // Stable public discovery node (Audius network; app_name is not a secret key).
  const fallback = "https://discoveryprovider.audius.co";
  try {
    const res = await fetch("https://api.audius.co");
    const json = (await res.json()) as { data?: string[] };
    const list = (json.data ?? []).filter(
      (h) => typeof h === "string" && /^https:\/\//.test(h) && h.includes("discovery"),
    );
    const pick = list[Math.floor(Math.random() * Math.max(list.length, 1))] ?? fallback;
    hostCache = { host: pick.replace(/\/$/, ""), at: now };
  } catch {
    hostCache = { host: fallback, at: now };
  }
  return hostCache.host;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

export type PookerTrackInfo = { title: string; artist: string };

/** Plays random streamable Audius tracks while the match is live. */
export class PookerMusic {
  private audio: HTMLAudioElement | null = null;
  private wanted = false;
  private muted = false;
  private playing = false;
  private queue: AudiusTrack[] = [];
  private host = "https://discoveryprovider.audius.co";
  private onTrack: ((info: PookerTrackInfo | null) => void) | null = null;
  private onError: ((msg: string) => void) | null = null;

  setHandlers(opts: {
    onTrack?: (info: PookerTrackInfo | null) => void;
    onError?: (msg: string) => void;
  }): void {
    this.onTrack = opts.onTrack ?? null;
    this.onError = opts.onError ?? null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.audio) this.audio.muted = muted;
    if (muted) this.pause();
    else if (this.wanted) void this.resume();
  }

  /** Start (or keep) random bed music — call after a user gesture. */
  async start(): Promise<void> {
    this.wanted = true;
    if (this.muted) return;
    if (this.playing && this.audio && !this.audio.paused) return;
    try {
      this.host = await discoveryHost();
      if (this.queue.length < 3) await this.refillQueue();
      await this.playNext();
    } catch (e) {
      this.onError?.(e instanceof Error ? e.message : "Music failed to start");
    }
  }

  stop(): void {
    this.wanted = false;
    this.playing = false;
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    this.onTrack?.(null);
  }

  private pause(): void {
    this.playing = false;
    this.audio?.pause();
  }

  private async resume(): Promise<void> {
    if (!this.wanted || this.muted) return;
    if (this.audio?.src) {
      try {
        await this.audio.play();
        this.playing = true;
        return;
      } catch {
        /* fall through to next track */
      }
    }
    await this.start();
  }

  private async refillQueue(): Promise<void> {
    const genre = GENRES[Math.floor(Math.random() * GENRES.length)]!;
    const url = `${this.host}/v1/tracks/trending?app_name=${encodeURIComponent(APP)}&genre=${encodeURIComponent(genre)}&limit=20`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Audius ${res.status}`);
    const json = (await res.json()) as { data?: AudiusTrack[] };
    const streamable = (json.data ?? []).filter((t) => t.is_streamable !== false && t.id);
    this.queue = shuffle(streamable);
    if (this.queue.length === 0) throw new Error("No streamable tracks right now");
  }

  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const el = new Audio();
    el.preload = "auto";
    el.volume = 0.28;
    el.crossOrigin = "anonymous";
    el.addEventListener("ended", () => {
      void this.playNext();
    });
    el.addEventListener("error", () => {
      void this.playNext();
    });
    this.audio = el;
    return el;
  }

  private async playNext(): Promise<void> {
    if (!this.wanted || this.muted) return;
    if (this.queue.length === 0) {
      try {
        await this.refillQueue();
      } catch (e) {
        this.onError?.(e instanceof Error ? e.message : "Could not load tracks");
        return;
      }
    }
    const track = this.queue.shift()!;
    if (this.queue.length < 2) void this.refillQueue().catch(() => undefined);

    const el = this.ensureAudio();
    el.muted = this.muted;
    // Stream endpoint redirects to CDN mp3 — browser follows it.
    el.src = `${this.host}/v1/tracks/${encodeURIComponent(track.id)}/stream?app_name=${encodeURIComponent(APP)}`;
    this.onTrack?.({
      title: track.title || "Untitled",
      artist: track.user?.name || "Audius",
    });
    try {
      await el.play();
      this.playing = true;
    } catch {
      // Autoplay blocked or bad stream — try another track once user has gestured.
      window.setTimeout(() => void this.playNext(), 400);
    }
  }
}
