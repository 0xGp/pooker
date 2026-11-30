import {
  CODE_LEN,
  COLOR_COUNT,
  MAX_GUESSES,
  POWER_PER_UNUSED,
  type GuessRow,
  type Hint,
  type Phase,
} from "./rules";

function scoreGuess(code: readonly number[], guess: readonly number[]): Hint {
  const codeUsed = new Array<boolean>(CODE_LEN).fill(false);
  const guessUsed = new Array<boolean>(CODE_LEN).fill(false);
  let black = 0;
  for (let i = 0; i < CODE_LEN; i++) {
    if (guess[i] === code[i]) {
      black++;
      codeUsed[i] = true;
      guessUsed[i] = true;
    }
  }
  let white = 0;
  for (let i = 0; i < CODE_LEN; i++) {
    if (guessUsed[i]) continue;
    for (let j = 0; j < CODE_LEN; j++) {
      if (codeUsed[j]) continue;
      if (guess[i] === code[j]) {
        white++;
        codeUsed[j] = true;
        break;
      }
    }
  }
  return { black, white };
}

function makeCode(seed: number): number[] {
  const out: number[] = [];
  let s = seed >>> 0 || 1;
  for (let i = 0; i < CODE_LEN; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    out.push((s % COLOR_COUNT) + 1);
  }
  return out;
}

/**
 * Local Mastermind mission. Secret code stays in-memory (mock of FHE seal).
 * Hints are only returned to the solver — never expose `code` via public API in UI.
 */
export class CipheropsMission {
  private readonly code: number[];
  private phase: Phase = "briefing";
  private rows: GuessRow[] = [];
  private power = 0;
  private readonly seed: number;

  private constructor(seed: number, code: number[]) {
    this.seed = seed;
    this.code = code;
  }

  static start(seed?: number): CipheropsMission {
    const s = (seed ?? (Date.now() & 0xffff)) || 1;
    return new CipheropsMission(s, makeCode(s));
  }

  get state() {
    return {
      phase: this.phase,
      rows: this.rows.slice(),
      guessesLeft: MAX_GUESSES - this.rows.length,
      power: this.power,
      seed: this.seed,
    };
  }

  /** Begin infiltrate. Code remains sealed from callers. */
  acceptBriefing(): void {
    if (this.phase !== "briefing") return;
    this.phase = "infiltrate";
  }

  submitGuess(guess: readonly number[]): GuessRow {
    if (this.phase !== "infiltrate") throw new Error("not infiltrating");
    if (guess.length !== CODE_LEN) throw new Error("need four signals");
    for (const g of guess) {
      if (g < 1 || g > COLOR_COUNT) throw new Error("invalid signal");
    }
    if (this.rows.length >= MAX_GUESSES) throw new Error("no attempts left");

    const hint = scoreGuess(this.code, guess);
    const row: GuessRow = { guess: [...guess], hint };
    this.rows.push(row);

    if (hint.black === CODE_LEN) {
      this.phase = "cleared";
      const unused = MAX_GUESSES - this.rows.length;
      this.power = Math.max(0, unused) * POWER_PER_UNUSED + POWER_PER_UNUSED;
      // Always at least one band of power for a clear
    } else if (this.rows.length >= MAX_GUESSES) {
      this.phase = "failed";
      this.power = 0;
    }
    return row;
  }

  /** Mock only — never wire to Sepolia UI. Tests / debug. */
  debugCode(): readonly number[] {
    return this.code.slice();
  }
}
