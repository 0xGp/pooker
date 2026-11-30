import {
  MAX_GUESSES,
  POWER_PER_UNUSED,
  WORD_LEN,
  type GuessRow,
  type Phase,
  type Tile,
} from "./rules";
import {
  buildDocGraph,
  pickLesson,
  trackMeta,
  type DocGraph,
  type TrackId,
  type WordLesson,
} from "./curriculum";

/** Standard Wordle coloring with duplicate-letter handling. */
export function scoreGuess(answer: string, guess: string): Tile[] {
  const a = answer.toUpperCase();
  const g = guess.toUpperCase();
  const tiles: Tile[] = Array.from({ length: WORD_LEN }, () => "gray");
  const remaining: Record<string, number> = {};

  for (let i = 0; i < WORD_LEN; i++) {
    if (g[i] === a[i]) {
      tiles[i] = "green";
    } else {
      const ch = a[i]!;
      remaining[ch] = (remaining[ch] ?? 0) + 1;
    }
  }
  for (let i = 0; i < WORD_LEN; i++) {
    if (tiles[i] === "green") continue;
    const ch = g[i]!;
    if ((remaining[ch] ?? 0) > 0) {
      tiles[i] = "yellow";
      remaining[ch]!--;
    }
  }
  return tiles;
}

export interface HintResult {
  readonly index: number;
  readonly text: string;
  readonly concept: string;
  readonly learnUrl: string;
  readonly remaining: number;
}

export interface GraphNodeView {
  readonly id: string;
  readonly label: string;
  readonly blurb: string;
  readonly url: string;
  readonly ring: 0 | 1 | 2;
  readonly x: number;
  readonly y: number;
  readonly open: boolean;
  readonly reachable: boolean;
}

/**
 * Local sealed Wordle + Zama academy track.
 * Doc graph is free to walk; Wordle tiles confirm. Answer sealed until round ends.
 */
export class CipherwordMatch {
  private readonly answer: string;
  private readonly lesson: WordLesson;
  private readonly track: TrackId;
  private readonly graph: DocGraph;
  private phase: Phase = "play";
  private rows: GuessRow[] = [];
  private power = 0;
  private readonly seed: number;
  private hintsUsed = 0;
  private readonly hintBudget: number;
  private readonly revealedHints: string[] = [];
  private readonly openNodes: Set<string>;

  private constructor(seed: number, track: TrackId, lesson: WordLesson) {
    this.seed = seed;
    this.track = track;
    this.lesson = lesson;
    this.answer = lesson.word.toUpperCase();
    this.hintBudget = trackMeta(track).hintBudget;
    this.graph = buildDocGraph(lesson);
    this.openNodes = new Set(this.graph.startIds);
  }

  static start(seed?: number, track: TrackId = "easy"): CipherwordMatch {
    const s = (seed ?? (Date.now() & 0xffff)) || 1;
    return new CipherwordMatch(s, track, pickLesson(track, s));
  }

  private isReachable(id: string): boolean {
    if (this.openNodes.has(id)) return false;
    return this.graph.edges.some(
      (e) =>
        (e.from === id && this.openNodes.has(e.to)) ||
        (e.to === id && this.openNodes.has(e.from)),
    );
  }

  get state() {
    const ended = this.phase === "won" || this.phase === "lost";
    const nodes: GraphNodeView[] = this.graph.nodes.map((n) => ({
      ...n,
      open: this.openNodes.has(n.id),
      reachable: this.isReachable(n.id),
    }));
    return {
      phase: this.phase,
      rows: this.rows.slice(),
      guessesLeft: MAX_GUESSES - this.rows.length,
      power: this.power,
      seed: this.seed,
      track: this.track,
      concept: this.lesson.concept,
      learnUrl: this.lesson.learnUrl,
      hintsUsed: this.hintsUsed,
      hintsLeft: Math.max(0, this.hintBudget - this.hintsUsed),
      hintBudget: this.hintBudget,
      revealedHints: this.revealedHints.slice(),
      trackLabel: trackMeta(this.track).label,
      answer: ended ? this.answer : null,
      meaning: ended ? this.lesson.concept : null,
      graph: {
        nodes,
        edges: this.graph.edges.slice(),
        openCount: this.openNodes.size,
        total: this.graph.nodes.length,
      },
    };
  }

  /**
   * Free hunt step: connect an adjacent Zama-doc node (no guess burned).
   */
  connectNode(id: string): { blurb: string; label: string; url: string } {
    if (this.phase !== "play") throw new Error("round over");
    if (this.openNodes.has(id)) {
      const n = this.graph.nodes.find((x) => x.id === id)!;
      return { blurb: n.blurb, label: n.label, url: n.url };
    }
    if (!this.isReachable(id)) throw new Error("connect from an open neighbour first");
    this.openNodes.add(id);
    const n = this.graph.nodes.find((x) => x.id === id)!;
    this.revealedHints.push(n.blurb);
    return { blurb: n.blurb, label: n.label, url: n.url };
  }

  /**
   * Spend one FHE.allow: auto-opens the next reachable graph node (shortcut).
   */
  allowHint(): HintResult {
    if (this.phase !== "play") throw new Error("round over");
    if (this.hintsUsed >= this.hintBudget) throw new Error("hint ACL exhausted");
    const next = this.graph.nodes.find((n) => this.isReachable(n.id));
    if (next) {
      this.connectNode(next.id);
    } else {
      const index = this.hintsUsed;
      const text =
        this.lesson.hints[index] ??
        this.lesson.hints[this.lesson.hints.length - 1] ??
        this.lesson.concept;
      this.revealedHints.push(text);
    }
    this.hintsUsed += 1;
    const last = this.revealedHints[this.revealedHints.length - 1] ?? this.lesson.concept;
    return {
      index: this.hintsUsed - 1,
      text: last,
      concept: this.lesson.concept,
      learnUrl: this.lesson.learnUrl,
      remaining: this.hintBudget - this.hintsUsed,
    };
  }

  submit(guessRaw: string): GuessRow {
    if (this.phase !== "play") throw new Error("round over");
    const guess = guessRaw.trim().toUpperCase();
    if (guess.length !== WORD_LEN || !/^[A-Z]+$/.test(guess)) throw new Error("need five letters");
    if (this.rows.length >= MAX_GUESSES) throw new Error("no guesses left");

    const tiles = scoreGuess(this.answer, guess);
    const row: GuessRow = { word: guess, tiles };
    this.rows.push(row);

    if (tiles.every((t) => t === "green")) {
      this.phase = "won";
      const unused = MAX_GUESSES - this.rows.length;
      const hintBonus = Math.max(0, this.hintBudget - this.hintsUsed) * 5;
      const graphBonus = this.openNodes.size * 3;
      this.power = (unused + 1) * POWER_PER_UNUSED + hintBonus + graphBonus;
    } else if (this.rows.length >= MAX_GUESSES) {
      this.phase = "lost";
      this.power = 0;
    }
    return row;
  }

  /** Tests only. */
  debugAnswer(): string {
    return this.answer;
  }

  debugLesson(): WordLesson {
    return this.lesson;
  }
}
