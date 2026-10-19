export type SfxName = "move" | "rotate" | "hold" | "lock" | "clear" | "quad" | "start" | "over";

interface Note {
  freq: number;
  dur: number;
  type: OscillatorType;
  gain: number;
}

const SOUNDS: Record<SfxName, readonly Note[]> = {
  move: [{ freq: 220, dur: 0.025, type: "square", gain: 0.04 }],
  rotate: [{ freq: 440, dur: 0.035, type: "square", gain: 0.05 }],
  hold: [
    { freq: 330, dur: 0.04, type: "square", gain: 0.05 },
    { freq: 494, dur: 0.05, type: "square", gain: 0.05 },
  ],
  lock: [{ freq: 110, dur: 0.06, type: "triangle", gain: 0.12 }],
  clear: [
    { freq: 523, dur: 0.06, type: "square", gain: 0.06 },
    { freq: 659, dur: 0.06, type: "square", gain: 0.06 },
    { freq: 784, dur: 0.09, type: "square", gain: 0.06 },
  ],
  quad: [
    { freq: 523, dur: 0.07, type: "square", gain: 0.07 },
    { freq: 659, dur: 0.07, type: "square", gain: 0.07 },
    { freq: 784, dur: 0.07, type: "square", gain: 0.07 },
    { freq: 1047, dur: 0.16, type: "square", gain: 0.07 },
  ],
  start: [
    { freq: 392, dur: 0.07, type: "square", gain: 0.06 },
    { freq: 523, dur: 0.1, type: "square", gain: 0.06 },
  ],
  over: [
    { freq: 392, dur: 0.12, type: "triangle", gain: 0.1 },
    { freq: 330, dur: 0.12, type: "triangle", gain: 0.1 },
    { freq: 262, dur: 0.24, type: "triangle", gain: 0.1 },
  ],
};

/** Tiny square-wave sound effects synthesized with Web Audio; no audio files. */
export class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;

  /** Must run inside a user gesture the first time so browsers allow audio. */
  unlock(): void {
    if (!this.ctx && typeof AudioContext !== "undefined") this.ctx = new AudioContext();
    void this.ctx?.resume();
  }

  play(name: SfxName): void {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return;
    let t = this.ctx.currentTime;
    for (const note of SOUNDS[name]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = note.type;
      osc.frequency.value = note.freq;
      gain.gain.setValueAtTime(note.gain, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + note.dur);
      t += note.dur;
    }
  }
}
