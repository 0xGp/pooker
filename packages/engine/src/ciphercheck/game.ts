import {
  BATTLE_LINE_ROWS,
  BOARD,
  CELLS,
  GLIMPSE_COST,
  idx,
  isCpu,
  isDark,
  isKing,
  isPlayer,
  type Cell,
  type Side,
  type Winner,
} from "./rules";

export { GLIMPSE_COST, BATTLE_LINE_ROWS };

export interface Move {
  readonly from: number;
  readonly to: number;
  readonly capture: number | null;
}

export interface CheckState {
  readonly cells: Uint8Array;
  readonly turn: Side;
  readonly winner: Winner;
  readonly mustContinue: number | null;
}

function emptyBoard(): Uint8Array {
  return new Uint8Array(CELLS);
}

function setup(): Uint8Array {
  const cells = emptyBoard();
  for (let r = 0; r < BOARD; r++) {
    for (let c = 0; c < BOARD; c++) {
      if (!isDark(r, c)) continue;
      const i = idx(r, c);
      if (r < 3) cells[i] = 3; // cpu men
      else if (r > 4) cells[i] = 1; // player men
    }
  }
  return cells;
}

function sideOf(cell: Cell): Side | null {
  if (isPlayer(cell)) return "player";
  if (isCpu(cell)) return "cpu";
  return null;
}

function forwardDir(side: Side): number {
  return side === "player" ? -1 : 1;
}

function dirsFor(cell: Cell, side: Side): readonly [number, number][] {
  const f = forwardDir(side);
  if (isKing(cell)) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  return [[f, -1], [f, 1]];
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < BOARD && c >= 0 && c < BOARD;
}

function enemy(cell: Cell, side: Side): boolean {
  return side === "player" ? isCpu(cell) : isPlayer(cell);
}

function promote(cell: Cell, to: number): Cell {
  const r = (to / BOARD) | 0;
  if (cell === 1 && r === 0) return 2;
  if (cell === 3 && r === BOARD - 1) return 4;
  return cell;
}

/** Legal moves for `side`. If `fromOnly` set, only that piece (multi-jump). */
export function legalMoves(cells: Uint8Array, side: Side, fromOnly: number | null = null): Move[] {
  const captures: Move[] = [];
  const quiet: Move[] = [];
  for (let from = 0; from < CELLS; from++) {
    if (fromOnly !== null && from !== fromOnly) continue;
    const piece = cells[from]! as Cell;
    if (sideOf(piece) !== side) continue;
    const r = (from / BOARD) | 0;
    const c = from % BOARD;
    for (const [dr, dc] of dirsFor(piece, side)) {
      const r1 = r + dr;
      const c1 = c + dc;
      if (!inBounds(r1, c1)) continue;
      const mid = idx(r1, c1);
      const midCell = cells[mid]! as Cell;
      if (midCell === 0) {
        if (fromOnly !== null) continue; // mid multi-jump: only captures
        quiet.push({ from, to: mid, capture: null });
        continue;
      }
      if (!enemy(midCell, side)) continue;
      const r2 = r + dr * 2;
      const c2 = c + dc * 2;
      if (!inBounds(r2, c2)) continue;
      const land = idx(r2, c2);
      if (cells[land] !== 0) continue;
      captures.push({ from, to: land, capture: mid });
    }
  }
  return captures.length > 0 ? captures : quiet;
}

/**
 * Fog view for one seat: your pieces always visible; enemy only if adjacent
 * OR (optional paid Glimpse) on the mid battle-line rows.
 */
export function fogView(
  cells: Uint8Array,
  viewer: Side = "player",
  peekBattleLine = false,
): Uint8Array {
  const view = cells.slice();
  const mine = viewer === "player" ? isPlayer : isCpu;
  const theirs = viewer === "player" ? isCpu : isPlayer;
  const adj = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    if (!mine(cells[i]! as Cell)) continue;
    const r = (i / BOARD) | 0;
    const c = i % BOARD;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr;
        const cc = c + dc;
        if (!inBounds(rr, cc)) continue;
        adj[idx(rr, cc)] = 1;
      }
    }
  }
  const line = new Set<number>(BATTLE_LINE_ROWS);
  for (let i = 0; i < CELLS; i++) {
    if (!theirs(cells[i]! as Cell)) continue;
    const r = (i / BOARD) | 0;
    if (adj[i]) continue;
    if (peekBattleLine && line.has(r)) continue; // Glimpse: show battle line
    view[i] = 0; // fog
  }
  return view;
}

/**
 * Watcher / guest fog: only pieces that touch an enemy are visible.
 * Lonely armies stay hidden so spectators never get a full-board dump.
 */
export function fogViewGuest(cells: Uint8Array): Uint8Array {
  const view = cells.slice();
  for (let i = 0; i < CELLS; i++) {
    const piece = cells[i]! as Cell;
    if (piece === 0) continue;
    const side = sideOf(piece);
    if (!side) continue;
    const r = (i / BOARD) | 0;
    const c = i % BOARD;
    let touching = false;
    for (let dr = -1; dr <= 1 && !touching; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (!inBounds(rr, cc)) continue;
        const other = cells[idx(rr, cc)]! as Cell;
        if (other !== 0 && sideOf(other) !== null && sideOf(other) !== side) {
          touching = true;
          break;
        }
      }
    }
    if (!touching) view[i] = 0;
  }
  return view;
}

export function countSide(cells: Uint8Array, side: Side): number {
  let n = 0;
  for (let i = 0; i < CELLS; i++) if (sideOf(cells[i]! as Cell) === side) n++;
  return n;
}

export interface CiphercheckSnapshot {
  readonly cells: Uint8Array;
  readonly turn: Side;
  readonly winner: Winner;
  readonly mustContinue: number | null;
  readonly peekLeft: Record<Side, number>;
  readonly lastGlimpse: Side | null;
}

export class CiphercheckMatch {
  private cells: Uint8Array;
  private turn: Side = "player";
  private winner: Winner = null;
  private mustContinue: number | null = null;
  /** Remaining Glimpse peeks (turns of battle-line vision). */
  private peekLeft: Record<Side, number> = { player: 0, cpu: 0 };
  private lastGlimpse: Side | null = null;

  private constructor(cells: Uint8Array) {
    this.cells = cells;
  }

  static start(): CiphercheckMatch {
    return new CiphercheckMatch(setup());
  }

  /** Restore authoritative board from SQLite / server snapshot. */
  static hydrate(snap: CiphercheckSnapshot): CiphercheckMatch {
    const m = new CiphercheckMatch(snap.cells.slice());
    m.turn = snap.turn;
    m.winner = snap.winner;
    m.mustContinue = snap.mustContinue;
    m.peekLeft = { player: snap.peekLeft.player, cpu: snap.peekLeft.cpu };
    m.lastGlimpse = snap.lastGlimpse;
    return m;
  }

  get state(): CheckState & {
    peekLeft: Record<Side, number>;
    lastGlimpse: Side | null;
    glimpseCost: number;
  } {
    return {
      cells: this.cells.slice(),
      turn: this.turn,
      winner: this.winner,
      mustContinue: this.mustContinue,
      peekLeft: { ...this.peekLeft },
      lastGlimpse: this.lastGlimpse,
      glimpseCost: GLIMPSE_COST,
    };
  }

  toSnapshot(): CiphercheckSnapshot {
    return {
      cells: this.cells.slice(),
      turn: this.turn,
      winner: this.winner,
      mustContinue: this.mustContinue,
      peekLeft: { ...this.peekLeft },
      lastGlimpse: this.lastGlimpse,
    };
  }

  /** Board as seen by one seat (fog + optional Glimpse). */
  visibleFor(viewer: Side): Uint8Array {
    return fogView(this.cells, viewer, this.peekLeft[viewer] > 0);
  }

  /** Guests: only contact pieces (adjacent to an enemy). Far armies stay sealed. */
  visibleForGuest(): Uint8Array {
    return fogViewGuest(this.cells);
  }

  /**
   * Paid spell: stake privacy money → temporary FHE.allow on mid battle-line cells.
   * Opponent is notified (social / deterrence). Returns true if cast.
   */
  castGlimpse(side: Side): { cost: number; notify: string } {
    if (this.winner) throw new Error("match over");
    if (this.peekLeft[side] > 0) throw new Error("Glimpse already active");
    this.peekLeft[side] = 1;
    this.lastGlimpse = side;
    const other = side === "player" ? "cpu" : "player";
    return {
      cost: GLIMPSE_COST,
      notify: `${side === "player" ? "Player 1" : "Player 2"} paid to peek at the middle of the board. ${other === "player" ? "Player 1" : "Player 2"} can see that notice.`,
    };
  }

  /** @deprecated use visibleFor("player") */
  get visible(): Uint8Array {
    return this.visibleFor("player");
  }

  movesFor(side: Side): Move[] {
    if (this.winner || this.turn !== side) return [];
    return legalMoves(this.cells, side, this.mustContinue);
  }

  movesForPlayer(): Move[] {
    return this.movesFor("player");
  }

  apply(move: Move, side: Side): void {
    if (this.winner) return;
    if (this.turn !== side) throw new Error("wrong turn");
    const legal = legalMoves(this.cells, side, this.mustContinue);
    const ok = legal.some((m) => m.from === move.from && m.to === move.to && m.capture === move.capture);
    if (!ok) throw new Error("illegal move");

    const piece = this.cells[move.from]! as Cell;
    this.cells[move.from] = 0;
    if (move.capture !== null) this.cells[move.capture] = 0;
    const landed = promote(piece, move.to);
    this.cells[move.to] = landed;

    if (move.capture !== null) {
      const more = legalMoves(this.cells, side, move.to).filter((m) => m.capture !== null);
      if (more.length > 0) {
        this.mustContinue = move.to;
        this.finishIfNeeded();
        return;
      }
    }
    this.mustContinue = null;
    // Glimpse lasts one full turn for the caster, then fog returns
    if (this.peekLeft[side] > 0) this.peekLeft[side] -= 1;
    this.turn = side === "player" ? "cpu" : "player";
    this.finishIfNeeded();
  }

  /** CPU: prefer captures, else first quiet move. */
  cpuMove(): Move | null {
    if (this.winner || this.turn !== "cpu") return null;
    const moves = legalMoves(this.cells, "cpu", this.mustContinue);
    if (moves.length === 0) {
      this.winner = "player";
      return null;
    }
    const pick = moves[0]!;
    this.apply(pick, "cpu");
    // Continue multi-jump automatically
    while (!this.winner && this.turn === "cpu" && this.mustContinue !== null) {
      const more = legalMoves(this.cells, "cpu", this.mustContinue);
      if (more.length === 0) break;
      this.apply(more[0]!, "cpu");
    }
    return pick;
  }

  private finishIfNeeded(): void {
    const p = countSide(this.cells, "player");
    const c = countSide(this.cells, "cpu");
    if (p === 0) this.winner = "cpu";
    else if (c === 0) this.winner = "player";
    else if (this.turn === "player" && legalMoves(this.cells, "player").length === 0) this.winner = "cpu";
    else if (this.turn === "cpu" && legalMoves(this.cells, "cpu").length === 0) this.winner = "player";
  }
}
