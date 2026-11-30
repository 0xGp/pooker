/** Ruleset "cipherops-v1": Encrypted Mastermind → hidden Power → duel. */
export const CIPHEROPS_RULESET_ID = "cipherops-v1";

export const CODE_LEN = 4;
export const COLOR_COUNT = 6;
export const MAX_GUESSES = 8;
/** Power per unused guess on clear. Cap = MAX_GUESSES * POWER_PER_UNUSED. */
export const POWER_PER_UNUSED = 12;

export type Phase = "briefing" | "infiltrate" | "cleared" | "failed";

export interface Hint {
  readonly black: number;
  readonly white: number;
}

export interface GuessRow {
  readonly guess: readonly number[];
  readonly hint: Hint;
}
