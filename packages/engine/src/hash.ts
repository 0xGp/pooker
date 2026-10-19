/** Incremental 32-bit FNV-1a over uint32 words, used to fingerprint engine state. */
export class Fnv1a32 {
  private h = 0x811c9dc5 | 0;

  word(value: number): this {
    let v = value | 0;
    for (let i = 0; i < 4; i++) {
      this.h ^= v & 0xff;
      this.h = Math.imul(this.h, 0x01000193);
      v >>>= 8;
    }
    return this;
  }

  bytes(values: ArrayLike<number>): this {
    for (let i = 0; i < values.length; i++) {
      this.h ^= values[i]! & 0xff;
      this.h = Math.imul(this.h, 0x01000193);
    }
    return this;
  }

  digest(): string {
    return (this.h >>> 0).toString(16).padStart(8, "0");
  }
}
