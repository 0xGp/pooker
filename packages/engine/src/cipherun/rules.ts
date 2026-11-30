/** Cipherun — privacy runner for Zama Season 5. */
export const CIPHERUN_RULESET_ID = "cipherun-v1";

export const LANE_COUNT = 3;
export type Lane = 0 | 1 | 2;

/** Public scanner: only survivable while cloaked (FHE hide). */
export type ObstacleKind = "scanner" | "wall" | "orb";

export const RUN_SPEED = 220;
export const SPAWN_EVERY_MS = 900;
export const PLAYER_X = 90;
export const HIT_RADIUS = 28;
export const CLOAK_DRAIN_PER_SEC = 22;
export const CLOAK_MAX = 100;
export const ORB_REFILL = 28;
