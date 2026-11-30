/** Ruleset "cipherword-v1": Encrypted Wordle — sealed answer, public guesses. */
export const CIPHERWORD_RULESET_ID = "cipherword-v1";

export const WORD_LEN = 5;
export const MAX_GUESSES = 6;
export const POWER_PER_UNUSED = 15;

export type Tile = "green" | "yellow" | "gray";
export type Phase = "play" | "won" | "lost";

export interface GuessRow {
  readonly word: string;
  readonly tiles: readonly Tile[];
}

/** @deprecated Prefer curriculum LESSONS — kept for legacy tests. */
export const ANSWERS = [
  "VAULT",
  "GHOST",
  "PROXY",
  "TOKEN",
  "PROOF",
  "SHARD",
  "BLAZE",
  "CRISP",
  "FLAME",
  "GRIND",
  "HASTE",
  "IVORY",
  "JOKER",
  "KNACK",
  "LUNAR",
  "MIRTH",
  "NOBLE",
  "OCEAN",
  "PRISM",
  "QUEST",
  "RADAR",
  "SOLAR",
  "TRUCE",
  "ULTRA",
  "VIVID",
  "WALTZ",
  "XENON",
  "YOUTH",
  "ZESTY",
  "OPERA",
] as const;
