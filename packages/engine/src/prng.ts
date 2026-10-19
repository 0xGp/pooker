/**
 * sfc32 ("Small Fast Counter") PRNG from the PractRand suite.
 *
 * Integer-only: every operation is a 32-bit integer op whose result is fully
 * specified by ECMA-262, so the sequence is identical in every JS engine.
 * Outputs are exposed as integers only; the usual `/ 2**32` float form is
 * intentionally absent so game logic cannot drift into floating point.
 */
export class Sfc32 {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(a: number, b: number, c: number, d: number) {
    this.a = a | 0;
    this.b = b | 0;
    this.c = c | 0;
    this.d = d | 0;
    for (let i = 0; i < 15; i++) this.nextU32();
  }

  /** Seeds from the first 16 bytes of `seed`, read as four big-endian uint32 words. */
  static fromSeed(seed: Uint8Array): Sfc32 {
    if (seed.length < 16) throw new Error("seed must be at least 16 bytes");
    const w = (i: number): number =>
      ((seed[i]! << 24) | (seed[i + 1]! << 16) | (seed[i + 2]! << 8) | seed[i + 3]!) | 0;
    return new Sfc32(w(0), w(4), w(8), w(12));
  }

  nextU32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** Unbiased integer in [0, n) via rejection sampling. */
  nextInt(n: number): number {
    if (!Number.isInteger(n) || n < 1 || n > 0x1_0000_0000) throw new Error("nextInt: n out of range");
    const limit = 0x1_0000_0000 - (0x1_0000_0000 % n);
    for (;;) {
      const r = this.nextU32();
      if (r < limit) return r % n;
    }
  }

  state(): readonly [number, number, number, number] {
    return [this.a >>> 0, this.b >>> 0, this.c >>> 0, this.d >>> 0];
  }
}
