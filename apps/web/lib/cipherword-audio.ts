/** Web-Audio SFX + soft music bed for Cipherword. No asset files. */

type Tone = { freq: number; dur: number; type: OscillatorType; gain: number };

function beep(ctx: AudioContext, notes: readonly Tone[], when = 0) {
  let t = ctx.currentTime + when;
  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type;
    osc.frequency.value = note.freq;
    gain.gain.setValueAtTime(note.gain, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + note.dur + 0.02);
    t += note.dur * 0.85;
  }
}

export class CipherwordAudio {
  private ctx: AudioContext | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  muted = false;
  musicOn = true;

  unlock(): void {
    if (typeof AudioContext === "undefined") return;
    if (!this.ctx) this.ctx = new AudioContext();
    void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopMusic();
    else if (this.musicOn) this.startMusic();
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (!on) this.stopMusic();
    else if (!this.muted) this.startMusic();
  }

  private alive(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return null;
    return this.ctx;
  }

  tap(): void {
    const ctx = this.alive();
    if (!ctx) return;
    beep(ctx, [{ freq: 520, dur: 0.04, type: "square", gain: 0.045 }]);
  }

  type(): void {
    const ctx = this.alive();
    if (!ctx) return;
    beep(ctx, [{ freq: 340 + Math.random() * 40, dur: 0.03, type: "square", gain: 0.035 }]);
  }

  chip(): void {
    const ctx = this.alive();
    if (!ctx) return;
    beep(ctx, [
      { freq: 660, dur: 0.05, type: "triangle", gain: 0.06 },
      { freq: 880, dur: 0.07, type: "triangle", gain: 0.05 },
    ]);
  }

  hint(): void {
    const ctx = this.alive();
    if (!ctx) return;
    beep(ctx, [
      { freq: 392, dur: 0.08, type: "sine", gain: 0.05 },
      { freq: 523, dur: 0.1, type: "sine", gain: 0.05 },
      { freq: 659, dur: 0.12, type: "sine", gain: 0.045 },
    ]);
  }

  reveal(kind: "green" | "yellow" | "gray"): void {
    const ctx = this.alive();
    if (!ctx) return;
    if (kind === "green") beep(ctx, [{ freq: 587, dur: 0.09, type: "square", gain: 0.07 }]);
    else if (kind === "yellow") beep(ctx, [{ freq: 440, dur: 0.08, type: "triangle", gain: 0.06 }]);
    else beep(ctx, [{ freq: 180, dur: 0.07, type: "triangle", gain: 0.05 }]);
  }

  win(): void {
    const ctx = this.alive();
    if (!ctx) return;
    beep(ctx, [
      { freq: 523, dur: 0.08, type: "square", gain: 0.07 },
      { freq: 659, dur: 0.08, type: "square", gain: 0.07 },
      { freq: 784, dur: 0.08, type: "square", gain: 0.07 },
      { freq: 1047, dur: 0.2, type: "square", gain: 0.08 },
    ]);
  }

  lose(): void {
    const ctx = this.alive();
    if (!ctx) return;
    beep(ctx, [
      { freq: 330, dur: 0.12, type: "triangle", gain: 0.08 },
      { freq: 262, dur: 0.14, type: "triangle", gain: 0.08 },
      { freq: 196, dur: 0.22, type: "triangle", gain: 0.09 },
    ]);
  }

  startMusic(): void {
    this.stopMusic();
    if (this.muted || !this.musicOn) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    const motif = [262, 311, 349, 392, 349, 311];
    let i = 0;
    this.musicTimer = setInterval(() => {
      if (this.muted || !this.musicOn || !this.ctx || this.ctx.state !== "running") return;
      const f = motif[i % motif.length]!;
      i += 1;
      beep(this.ctx, [{ freq: f, dur: 0.28, type: "sine", gain: 0.018 }]);
    }, 420);
  }

  stopMusic(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  dispose(): void {
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
  }
}
