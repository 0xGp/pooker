import {
  CLOAK_DRAIN_PER_SEC,
  CLOAK_MAX,
  HIT_RADIUS,
  LANE_COUNT,
  ORB_REFILL,
  PLAYER_X,
  RUN_SPEED,
  SPAWN_EVERY_MS,
  type Lane,
  type ObstacleKind,
} from "./rules";

export interface Obstacle {
  readonly id: number;
  x: number;
  lane: Lane;
  kind: ObstacleKind;
}

export type RunPhase = "ready" | "running" | "dead";

/**
 * Auto-runner: dodge walls with up/down; dodge public scanners with FHE cloak.
 * Litmus: if position were always public, scanners would always kill you.
 */
export class CipherunMatch {
  private phase: RunPhase = "ready";
  private lane: Lane = 1;
  private cloak = false;
  private energy = CLOAK_MAX;
  private distance = 0;
  private survived = 0;
  private scanned = 0;
  private elapsed = 0;
  private spawnAcc = 0;
  private nextId = 1;
  private obstacles: Obstacle[] = [];
  private readonly seed: number;
  private rng: number;

  private constructor(seed: number) {
    this.seed = seed;
    this.rng = seed >>> 0 || 1;
  }

  static start(seed?: number): CipherunMatch {
    return new CipherunMatch((seed ?? (Date.now() & 0xffff)) || 1);
  }

  private next(): number {
    let s = this.rng;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.rng = s >>> 0;
    return this.rng;
  }

  get state() {
    return {
      phase: this.phase,
      lane: this.lane,
      cloak: this.cloak && this.energy > 0,
      energy: Math.round(this.energy),
      distance: Math.floor(this.distance),
      survived: this.survived,
      scanned: this.scanned,
      obstacles: this.obstacles.map((o) => ({ ...o })),
      seed: this.seed,
    };
  }

  begin(): void {
    if (this.phase !== "ready" && this.phase !== "dead") return;
    this.phase = "running";
    this.lane = 1;
    this.cloak = false;
    this.energy = CLOAK_MAX;
    this.distance = 0;
    this.survived = 0;
    this.scanned = 0;
    this.elapsed = 0;
    this.spawnAcc = 400;
    this.obstacles = [];
  }

  setLane(lane: Lane): void {
    if (this.phase !== "running") return;
    this.lane = Math.max(0, Math.min(LANE_COUNT - 1, lane)) as Lane;
  }

  move(delta: -1 | 1): void {
    this.setLane((this.lane + delta) as Lane);
  }

  setCloak(on: boolean): void {
    if (this.phase !== "running") return;
    this.cloak = on && this.energy > 0;
  }

  /** Advance simulation by dt seconds. */
  tick(dt: number): void {
    if (this.phase !== "running") return;
    const step = Math.min(dt, 0.05);
    this.elapsed += step;
    this.distance += RUN_SPEED * step * 0.1;
    this.spawnAcc += step * 1000;

    if (this.cloak && this.energy > 0) {
      this.energy = Math.max(0, this.energy - CLOAK_DRAIN_PER_SEC * step);
      if (this.energy <= 0) this.cloak = false;
    }

    const speed = RUN_SPEED * (1 + Math.min(1.2, this.elapsed * 0.04));
    for (const o of this.obstacles) o.x -= speed * step;

    while (this.spawnAcc >= SPAWN_EVERY_MS) {
      this.spawnAcc -= SPAWN_EVERY_MS * (0.85 + (this.next() % 30) / 100);
      this.spawn();
    }

    this.obstacles = this.obstacles.filter((o) => o.x > -40);

    for (const o of this.obstacles) {
      if (o.lane !== this.lane) continue;
      if (Math.abs(o.x - PLAYER_X) > HIT_RADIUS) continue;

      if (o.kind === "orb") {
        this.energy = Math.min(CLOAK_MAX, this.energy + ORB_REFILL);
        o.x = -999;
        continue;
      }
      if (o.kind === "wall") {
        this.phase = "dead";
        return;
      }
      if (o.kind === "scanner") {
        if (this.cloak && this.energy > 0) {
          this.survived += 1;
          o.x = -999;
        } else {
          this.scanned += 1;
          this.phase = "dead";
          return;
        }
      }
    }

    this.obstacles = this.obstacles.filter((o) => o.x > -40);
  }

  private spawn(): void {
    const r = this.next() % 100;
    const lane = (this.next() % LANE_COUNT) as Lane;
    let kind: ObstacleKind;
    if (r < 18) kind = "orb";
    else if (r < 55) kind = "scanner";
    else kind = "wall";

    // Occasionally stack a second threat on another lane
    this.obstacles.push({
      id: this.nextId++,
      x: 520 + (this.next() % 80),
      lane,
      kind,
    });
    if ((this.next() % 100) < 35) {
      const other = ((lane + 1 + (this.next() % 2)) % LANE_COUNT) as Lane;
      this.obstacles.push({
        id: this.nextId++,
        x: 520 + (this.next() % 40),
        lane: other,
        kind: (this.next() % 100) < 50 ? "scanner" : "wall",
      });
    }
  }
}
