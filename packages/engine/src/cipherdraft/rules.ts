/** Ruleset "cipherdraft-v1": sealed simultaneous Relic draft. */
export const CIPHERDRAFT_RULESET_ID = "cipherdraft-v1";

export const POOL_SIZE = 8;
export const ROUNDS = 4;
export const MIN_PRIORITY = 1;
export const MAX_PRIORITY = 99;

export interface Relic {
  readonly id: number;
  readonly name: string;
  readonly power: number;
  readonly blurb: string;
}

/** Public catalog — powers are visible; picks are not. */
export const RELICS: readonly Relic[] = [
  { id: 0, name: "Silence Shard", power: 9, blurb: "Mute a reveal." },
  { id: 1, name: "Fog Lens", power: 7, blurb: "Blur one rival slot." },
  { id: 2, name: "Proof Seal", power: 8, blurb: "Lock a score bit." },
  { id: 3, name: "Echo Coin", power: 5, blurb: "Copy last power." },
  { id: 4, name: "Vault Key", power: 10, blurb: "Highest raw power." },
  { id: 5, name: "Drift Feather", power: 4, blurb: "Soft priority bump." },
  { id: 6, name: "Iron Quill", power: 6, blurb: "Steady mid pick." },
  { id: 7, name: "Glass Spark", power: 3, blurb: "Cheap decoy." },
];

export type DraftPhase = "pick" | "reveal" | "over";
export type Winner = "player" | "cpu" | "draw" | null;
