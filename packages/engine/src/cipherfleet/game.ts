import { generatePuzzle } from "../sudoku/puzzle";
import { BOARD, CELLS, SHIP_CELLS, SHIP_LENGTHS, type ShotResult, type WinKind } from "./rules";

export type Dir = "H" | "V";

export interface ShipSpec {
  readonly length: number;
  readonly row: number;
  readonly col: number;
  readonly dir: Dir;
}

/** One player's sealed fleet: solution digits on ship cells, water elsewhere. */
export class FleetBoard {
  /** 0 = water, 1–9 = ship digit from the Sudoku solution. */
  readonly cells: Uint8Array;
  /** Bit mask of cells that are part of any ship. */
  readonly hull: Uint8Array;
  readonly solution: Uint8Array;
  private readonly shipCells: readonly Uint8Array[];
  private readonly hitMask: Uint8Array;
  private shipsSunk = 0;

  private constructor(solution: Uint8Array, cells: Uint8Array, hull: Uint8Array, shipCells: readonly Uint8Array[]) {
    this.solution = solution;
    this.cells = cells;
    this.hull = hull;
    this.shipCells = shipCells;
    this.hitMask = new Uint8Array(CELLS);
  }

  static fromSeedAndShips(seed: Uint8Array, ships: readonly ShipSpec[]): { ok: true; board: FleetBoard } | { ok: false; reason: string } {
    const puzzle = generatePuzzle(seed);
    const solution = puzzle.solution;
    const placed = placeShips(solution, ships);
    if (!placed.ok) return placed;
    return { ok: true, board: new FleetBoard(solution, placed.cells, placed.hull, placed.shipCells) };
  }

  get sunkCount(): number {
    return this.shipsSunk;
  }

  get shipsTotal(): number {
    return this.shipCells.length;
  }

  get hullRemaining(): number {
    let n = 0;
    for (let i = 0; i < CELLS; i++) if (this.hull[i] && !this.hitMask[i]) n++;
    return n;
  }

  /** Fire at a cell. Returns shot kind and digit (1–9) on hit/sunk. */
  fire(row: number, col: number): { result: ShotResult; digit: number; cell: number } {
    if (row < 0 || row >= BOARD || col < 0 || col >= BOARD) return { result: "miss", digit: 0, cell: -1 };
    const cell = row * BOARD + col;
    if (this.hitMask[cell]) return { result: "repeat", digit: 0, cell };
    this.hitMask[cell] = 1;
    if (!this.hull[cell]) return { result: "miss", digit: 0, cell };
    const digit = this.cells[cell]!;
    let sunk = false;
    for (const ship of this.shipCells) {
      let allHit = true;
      let onShip = false;
      for (let i = 0; i < ship.length; i++) {
        const c = ship[i]!;
        if (c === cell) onShip = true;
        if (!this.hitMask[c]) allHit = false;
      }
      if (onShip && allHit) {
        sunk = true;
        this.shipsSunk++;
        break;
      }
    }
    return { result: sunk ? "sunk" : "hit", digit, cell };
  }

  /** Clue grid for Relic Sudoku: solution digits only where hull was hit. */
  relicClues(): Uint8Array {
    const clues = new Uint8Array(CELLS);
    for (let i = 0; i < CELLS; i++) if (this.hitMask[i] && this.hull[i]) clues[i] = this.cells[i]!;
    return clues;
  }

  fleetDestroyed(): boolean {
    return this.hullRemaining === 0;
  }
}

function placeShips(
  solution: Uint8Array,
  ships: readonly ShipSpec[],
): { ok: true; cells: Uint8Array; hull: Uint8Array; shipCells: Uint8Array[] } | { ok: false; reason: string } {
  if (ships.length !== SHIP_LENGTHS.length) return { ok: false, reason: "need all ship lengths" };
  const need = new Map<number, number>();
  for (const length of SHIP_LENGTHS) need.set(length, (need.get(length) ?? 0) + 1);
  const got = new Map<number, number>();
  const hull = new Uint8Array(CELLS);
  const cells = new Uint8Array(CELLS);
  const shipCells: Uint8Array[] = [];

  for (const ship of ships) {
    if (!need.has(ship.length)) return { ok: false, reason: "unknown ship length" };
    const next = (got.get(ship.length) ?? 0) + 1;
    if (next > (need.get(ship.length) ?? 0)) return { ok: false, reason: "duplicate ship length slot" };
    got.set(ship.length, next);
    const coords = expandShip(ship);
    if (!coords) return { ok: false, reason: "ship out of bounds" };
    for (const c of coords) {
      if (hull[c]) return { ok: false, reason: "ships overlap" };
    }
    const buf = new Uint8Array(coords.length);
    for (let i = 0; i < coords.length; i++) {
      const c = coords[i]!;
      hull[c] = 1;
      cells[c] = solution[c]!;
      buf[i] = c;
    }
    shipCells.push(buf);
  }

  let hullCount = 0;
  for (let i = 0; i < CELLS; i++) hullCount += hull[i]!;
  if (hullCount !== SHIP_CELLS) return { ok: false, reason: "hull cell count mismatch" };
  return { ok: true, cells, hull, shipCells };
}

function expandShip(ship: ShipSpec): number[] | null {
  const out: number[] = [];
  for (let i = 0; i < ship.length; i++) {
    const r = ship.dir === "V" ? ship.row + i : ship.row;
    const c = ship.dir === "H" ? ship.col + i : ship.col;
    if (r < 0 || r >= BOARD || c < 0 || c >= BOARD) return null;
    out.push(r * BOARD + c);
  }
  return out;
}

/** Auto-place ships for CPU / quickstart: scan for free runs. */
export function autoPlaceShips(seed: Uint8Array): ShipSpec[] {
  const puzzle = generatePuzzle(seed);
  const occupied = new Uint8Array(CELLS);
  const specs: ShipSpec[] = [];
  let salt = 0;
  for (const length of SHIP_LENGTHS) {
    let placed = false;
    for (let attempt = 0; attempt < 200 && !placed; attempt++) {
      salt++;
      const dir: Dir = (salt & 1) === 0 ? "H" : "V";
      const row = (salt * 7 + length * 3 + attempt) % BOARD;
      const col = (salt * 11 + length * 5 + attempt * 2) % BOARD;
      const spec: ShipSpec = { length, row, col, dir };
      const coords = expandShip(spec);
      if (!coords) continue;
      if (coords.some((c) => occupied[c])) continue;
      for (const c of coords) occupied[c] = 1;
      specs.push(spec);
      placed = true;
    }
    if (!placed) throw new Error(`could not auto-place ship length ${length}`);
  }
  void puzzle;
  return specs;
}

export interface MatchState {
  readonly phase: "place" | "battle" | "over";
  readonly turn: "attacker" | "defender";
  readonly win: WinKind;
  readonly winner: "player" | "enemy" | null;
}

/**
 * Heads-up Cipherfleet match: player attacks the enemy fleet; enemy auto-fires back.
 * Relic Sudoku uses clues stolen from hits on the enemy board.
 */
export class CipherfleetMatch {
  readonly enemy: FleetBoard;
  readonly player: FleetBoard;
  private phase: "battle" | "over" = "battle";
  private turn: "attacker" | "defender" = "attacker";
  private win: WinKind = null;
  private winner: "player" | "enemy" | null = null;
  private readonly relicDigits = new Uint8Array(CELLS);
  private readonly playerHits = new Uint8Array(CELLS);
  private readonly enemyHitsOnPlayer = new Uint8Array(CELLS);

  constructor(player: FleetBoard, enemy: FleetBoard) {
    this.player = player;
    this.enemy = enemy;
  }

  static start(playerSeed: Uint8Array, enemySeed: Uint8Array, playerShips: readonly ShipSpec[]): CipherfleetMatch {
    const player = FleetBoard.fromSeedAndShips(playerSeed, playerShips);
    if (!player.ok) throw new Error(player.reason);
    const enemyShips = autoPlaceShips(enemySeed);
    const enemy = FleetBoard.fromSeedAndShips(enemySeed, enemyShips);
    if (!enemy.ok) throw new Error(enemy.reason);
    return new CipherfleetMatch(player.board, enemy.board);
  }

  get state(): MatchState {
    return { phase: this.phase, turn: this.turn, win: this.win, winner: this.winner };
  }

  get relicClues(): Uint8Array {
    return this.relicDigits.slice();
  }

  get enemySolution(): Uint8Array {
    return this.enemy.solution;
  }

  playerFire(row: number, col: number): { result: ShotResult; digit: number } {
    if (this.phase !== "battle" || this.turn !== "attacker") return { result: "repeat", digit: 0 };
    const shot = this.enemy.fire(row, col);
    if (shot.result === "repeat") return { result: "repeat", digit: 0 };
    if (shot.result === "hit" || shot.result === "sunk") {
      this.playerHits[shot.cell] = 1;
      this.relicDigits[shot.cell] = shot.digit;
    }
    if (this.enemy.fleetDestroyed()) {
      this.finish("fleet", "player");
      return { result: shot.result, digit: shot.digit };
    }
    this.turn = "defender";
    return { result: shot.result, digit: shot.digit };
  }

  /** CPU fires at a random unhit player cell. */
  enemyFire(pick: (free: number[]) => number): { result: ShotResult; digit: number; cell: number } {
    if (this.phase !== "battle" || this.turn !== "defender") return { result: "repeat", digit: 0, cell: -1 };
    const free: number[] = [];
    for (let i = 0; i < CELLS; i++) if (!this.enemyHitsOnPlayer[i]) free.push(i);
    if (free.length === 0) {
      this.finish("fleet", "player");
      return { result: "miss", digit: 0, cell: -1 };
    }
    const cell = pick(free);
    const row = (cell / BOARD) | 0;
    const col = cell % BOARD;
    const shot = this.player.fire(row, col);
    this.enemyHitsOnPlayer[cell] = 1;
    if (this.player.fleetDestroyed()) {
      this.finish("fleet", "enemy");
      return { result: shot.result, digit: shot.digit, cell };
    }
    this.turn = "attacker";
    return { result: shot.result, digit: shot.digit, cell };
  }

  /** Player submits a full Relic grid; wins if it matches the enemy solution. */
  submitRelic(grid: Uint8Array): boolean {
    if (this.phase !== "battle") return false;
    if (grid.length !== CELLS) return false;
    for (let i = 0; i < CELLS; i++) {
      if (grid[i] !== this.enemy.solution[i]) return false;
    }
    this.finish("relic", "player");
    return true;
  }

  private finish(win: WinKind, winner: "player" | "enemy"): void {
    this.phase = "over";
    this.win = win;
    this.winner = winner;
  }
}
