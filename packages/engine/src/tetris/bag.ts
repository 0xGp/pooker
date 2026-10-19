import type { Sfc32 } from "../prng";
import { ALL_PIECES, type Piece } from "./pieces";

/** Guideline "Random Generator": deals all seven pieces in a seeded Fisher-Yates order, then repeats. */
export class SevenBag {
  private readonly queue: Piece[] = [];

  constructor(
    private readonly rng: Sfc32,
    private readonly lookahead: number,
  ) {
    this.refill();
  }

  next(): Piece {
    const piece = this.queue.shift()!;
    this.refill();
    return piece;
  }

  peek(count: number): readonly Piece[] {
    return this.queue.slice(0, count);
  }

  /** Full internal queue, for state hashing. */
  contents(): readonly Piece[] {
    return this.queue;
  }

  rngState(): readonly number[] {
    return this.rng.state();
  }

  private refill(): void {
    while (this.queue.length <= this.lookahead) {
      const bag = ALL_PIECES.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = this.rng.nextInt(i + 1);
        const tmp = bag[i]!;
        bag[i] = bag[j]!;
        bag[j] = tmp;
      }
      this.queue.push(...bag);
    }
  }
}
