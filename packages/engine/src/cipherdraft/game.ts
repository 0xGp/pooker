import {
  MAX_PRIORITY,
  MIN_PRIORITY,
  POOL_SIZE,
  RELICS,
  ROUNDS,
  type DraftPhase,
  type Relic,
  type Winner,
} from "./rules";

export interface SealedPick {
  readonly relicId: number;
  readonly priority: number;
}

export interface RoundResult {
  readonly round: number;
  readonly playerPick: number;
  readonly cpuPick: number;
  readonly playerGot: number | null;
  readonly cpuGot: number | null;
  readonly collided: boolean;
  readonly note: string;
}

export interface DraftState {
  readonly phase: DraftPhase;
  readonly round: number;
  readonly remaining: readonly number[];
  readonly playerHand: readonly number[];
  readonly cpuHand: readonly number[];
  readonly history: readonly RoundResult[];
  readonly winner: Winner;
  readonly playerScore: number;
  readonly cpuScore: number;
}

function scoreOf(hand: readonly number[]): number {
  let s = 0;
  for (const id of hand) s += RELICS[id]!.power;
  return s;
}

function assertPick(remaining: readonly number[], pick: SealedPick): void {
  if (!remaining.includes(pick.relicId)) throw new Error("relic not in pool");
  if (pick.priority < MIN_PRIORITY || pick.priority > MAX_PRIORITY) throw new Error("priority out of range");
}

/**
 * Heads-up sealed draft. Picks are submitted sealed; resolve() opens the round.
 * CPU strategy is deterministic from a salt (mock / tests).
 */
export class CipherdraftMatch {
  private phase: DraftPhase = "pick";
  private round = 1;
  private remaining: number[];
  private playerHand: number[] = [];
  private cpuHand: number[] = [];
  private history: RoundResult[] = [];
  private winner: Winner = null;
  private sealedPlayer: SealedPick | null = null;
  private sealedCpu: SealedPick | null = null;
  private readonly salt: number;

  private constructor(salt: number) {
    this.salt = salt;
    this.remaining = RELICS.map((r) => r.id);
  }

  static start(salt = 1): CipherdraftMatch {
    return new CipherdraftMatch(salt >>> 0);
  }

  get state(): DraftState {
    return {
      phase: this.phase,
      round: this.round,
      remaining: this.remaining.slice(),
      playerHand: this.playerHand.slice(),
      cpuHand: this.cpuHand.slice(),
      history: this.history.slice(),
      winner: this.winner,
      playerScore: scoreOf(this.playerHand),
      cpuScore: scoreOf(this.cpuHand),
    };
  }

  get catalog(): readonly Relic[] {
    return RELICS;
  }

  /** Player locks a sealed pick for the current round. */
  lockPlayer(pick: SealedPick): void {
    if (this.phase !== "pick") throw new Error("not picking");
    if (this.sealedPlayer) throw new Error("already locked");
    assertPick(this.remaining, pick);
    this.sealedPlayer = pick;
  }

  /** CPU locks using a simple heuristic (highest power with priority from salt). */
  lockCpu(): SealedPick {
    if (this.phase !== "pick") throw new Error("not picking");
    if (this.sealedCpu) throw new Error("cpu already locked");
    const ranked = this.remaining
      .slice()
      .sort((a, b) => RELICS[b]!.power - RELICS[a]!.power || a - b);
    const prefer = ranked[(this.salt + this.round) % ranked.length]!;
    // Often contest the top remaining power so collisions happen in demos.
    const top = ranked[0]!;
    const relicId = this.round % 2 === 1 ? top : prefer;
    const priority = MIN_PRIORITY + ((this.salt * 17 + this.round * 13 + relicId * 7) % (MAX_PRIORITY - MIN_PRIORITY + 1));
    const pick = { relicId, priority };
    assertPick(this.remaining, pick);
    this.sealedCpu = pick;
    return pick;
  }

  get playerLocked(): boolean {
    return this.sealedPlayer !== null;
  }

  get cpuLocked(): boolean {
    return this.sealedCpu !== null;
  }

  /** Reveal both sealed picks and assign relics. */
  resolve(): RoundResult {
    if (this.phase !== "pick") throw new Error("not picking");
    if (!this.sealedPlayer || !this.sealedCpu) throw new Error("both must lock");

    const playerPick = this.sealedPlayer.relicId;
    const cpuPick = this.sealedCpu.relicId;
    const collided = playerPick === cpuPick;
    let playerGot: number | null = null;
    let cpuGot: number | null = null;
    let note: string;

    if (!collided) {
      playerGot = playerPick;
      cpuGot = cpuPick;
      note = "Different sealed picks — both take.";
    } else if (this.sealedPlayer.priority > this.sealedCpu.priority) {
      playerGot = playerPick;
      note = `Collision on ${RELICS[playerPick]!.name} — your priority ${this.sealedPlayer.priority} wins.`;
    } else if (this.sealedCpu.priority > this.sealedPlayer.priority) {
      cpuGot = cpuPick;
      note = `Collision on ${RELICS[cpuPick]!.name} — CPU priority ${this.sealedCpu.priority} wins.`;
    } else {
      // Exact priority tie: salt parity (stand-in for FHE.rand).
      if ((this.salt + this.round) % 2 === 0) {
        playerGot = playerPick;
        note = `Collision + tied priority — mock rand awards you ${RELICS[playerPick]!.name}.`;
      } else {
        cpuGot = cpuPick;
        note = `Collision + tied priority — mock rand awards CPU ${RELICS[cpuPick]!.name}.`;
      }
    }

    if (playerGot !== null) {
      this.playerHand.push(playerGot);
      this.remaining = this.remaining.filter((id) => id !== playerGot);
    }
    if (cpuGot !== null) {
      this.cpuHand.push(cpuGot);
      this.remaining = this.remaining.filter((id) => id !== cpuGot);
    }

    const result: RoundResult = {
      round: this.round,
      playerPick,
      cpuPick,
      playerGot,
      cpuGot,
      collided,
      note,
    };
    this.history.push(result);
    this.sealedPlayer = null;
    this.sealedCpu = null;

    if (this.round >= ROUNDS || this.remaining.length === 0) {
      this.phase = "over";
      const ps = scoreOf(this.playerHand);
      const cs = scoreOf(this.cpuHand);
      this.winner = ps > cs ? "player" : cs > ps ? "cpu" : "draw";
    } else {
      this.round += 1;
      this.phase = "pick";
    }
    return result;
  }
}
