import {
  BATTLE_LINE_ROWS,
  BOARD,
  CELLS,
  GLIMPSE_COST,
  PEEK_FEE_WEI,
  idx,
  isCpu,
  isDark,
  isKing,
  isPlayer,
  type Cell,
  type Side,
  type Winner,
} from "./rules";

export { GLIMPSE_COST, BATTLE_LINE_ROWS, PEEK_FEE_WEI };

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

const KING_DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

function manDirs(side: Side): readonly [number, number][] {
  const f = forwardDir(side);
  return [
    [f, -1],
    [f, 1],
  ];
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

/** Men: one square forward-diagonal. Kings: fly any distance on all four diagonals. */
function appendManMoves(
  cells: Uint8Array,
  side: Side,
  from: number,
  capturesOnly: boolean,
  captures: Move[],
  quiet: Move[],
): void {
  const r = (from / BOARD) | 0;
  const c = from % BOARD;
  for (const [dr, dc] of manDirs(side)) {
    const r1 = r + dr;
    const c1 = c + dc;
    if (!inBounds(r1, c1)) continue;
    const mid = idx(r1, c1);
    const midCell = cells[mid]! as Cell;
    if (midCell === 0) {
      if (!capturesOnly) quiet.push({ from, to: mid, capture: null });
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

/** Flying king: slide/capture along diagonals left/right and forward/back — any distance. */
function appendKingMoves(
  cells: Uint8Array,
  side: Side,
  from: number,
  capturesOnly: boolean,
  captures: Move[],
  quiet: Move[],
): void {
  const r0 = (from / BOARD) | 0;
  const c0 = from % BOARD;
  for (const [dr, dc] of KING_DIRS) {
    let r = r0 + dr;
    let c = c0 + dc;
    let seenEnemy: number | null = null;
    while (inBounds(r, c)) {
      const i = idx(r, c);
      const cell = cells[i]! as Cell;
      if (cell === 0) {
        if (seenEnemy === null) {
          if (!capturesOnly) quiet.push({ from, to: i, capture: null });
        } else {
          captures.push({ from, to: i, capture: seenEnemy });
        }
        r += dr;
        c += dc;
        continue;
      }
      if (seenEnemy !== null) break; // blocked after the jumped piece
      if (!enemy(cell, side)) break; // own piece blocks
      seenEnemy = i;
      r += dr;
      c += dc;
    }
  }
}

/** Legal moves for `side`. If `fromOnly` set, only that piece (multi-jump). */
export function legalMoves(cells: Uint8Array, side: Side, fromOnly: number | null = null): Move[] {
  const captures: Move[] = [];
  const quiet: Move[] = [];
  const capturesOnly = fromOnly !== null;
  for (let from = 0; from < CELLS; from++) {
    if (fromOnly !== null && from !== fromOnly) continue;
    const piece = cells[from]! as Cell;
    if (sideOf(piece) !== side) continue;
    if (isKing(piece)) appendKingMoves(cells, side, from, capturesOnly, captures, quiet);
    else appendManMoves(cells, side, from, capturesOnly, captures, quiet);
  }
  return captures.length > 0 ? captures : quiet;
}

/**
 * Fog view for one seat: your pieces always visible; enemy only if adjacent
 * OR on paid Peek cells (opponent’s last move trail: from / to / capture).
 */
export function fogView(
  cells: Uint8Array,
  viewer: Side = "player",
  peekCells: readonly number[] | boolean = [],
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
  // Legacy: boolean true meant mid battle-line Peek
  const peekSet = new Set<number>(
    typeof peekCells === "boolean"
      ? peekCells
        ? BATTLE_LINE_ROWS.flatMap((row) => {
            const out: number[] = [];
            for (let c = 0; c < BOARD; c++) if (isDark(row, c)) out.push(idx(row, c));
            return out;
          })
        : []
      : peekCells,
  );
  for (let i = 0; i < CELLS; i++) {
    if (!theirs(cells[i]! as Cell)) continue;
    if (adj[i]) continue;
    if (peekSet.has(i)) continue; // Peek: show enemy on last-move trail
    view[i] = 0; // fog
  }
  return view;
}

/** Unique cell indexes for a move trail (from, to, optional capture). */
export function moveTrailCells(move: Move): number[] {
  const cells = [move.from, move.to];
  if (move.capture !== null) cells.push(move.capture);
  return [...new Set(cells)];
}

/** Merge several hops (multi-jump) into one Peek trail. */
export function movesTrailCells(moves: readonly Move[]): number[] {
  const out = new Set<number>();
  for (const m of moves) for (const c of moveTrailCells(m)) out.add(c);
  return [...out];
}

/** Prefer longer capture chains, then promotion pressure, then random among ties. */
export function pickCpuMove(cells: Uint8Array, side: Side, moves: readonly Move[]): Move {
  if (moves.length === 0) throw new Error("no moves");
  if (moves.length === 1) return moves[0]!;

  let bestScore = -Infinity;
  const best: Move[] = [];
  for (const move of moves) {
    let score = move.capture !== null ? 100 : 0;
    const toR = (move.to / BOARD) | 0;
    score += side === "cpu" ? toR : BOARD - 1 - toR;
    if ((side === "cpu" && toR === BOARD - 1) || (side === "player" && toR === 0)) score += 40;

    if (move.capture !== null) {
      const next = cells.slice();
      const piece = next[move.from]! as Cell;
      next[move.from] = 0;
      next[move.capture] = 0;
      next[move.to] = promote(piece, move.to);
      const more = legalMoves(next, side, move.to).filter((m) => m.capture !== null);
      score += more.length * 35;
    }

    if (score > bestScore) {
      bestScore = score;
      best.length = 0;
      best.push(move);
    } else if (score === bestScore) {
      best.push(move);
    }
  }
  return best[Math.floor(Math.random() * best.length)]!;
}

/**
 * Bird's-eye / guest view: full clear board (everyone can watch play).
 * Guests still cannot move or Peek — stake only.
 */
export function fogViewGuest(cells: Uint8Array): Uint8Array {
  return cells.slice();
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
  readonly peekCells?: Record<Side, number[]>;
  readonly lastMove?: Record<Side, Move | null>;
  /** Full multi-jump trail per side (from / landings / captures). */
  readonly lastTrail?: Record<Side, number[]>;
}

export class CiphercheckMatch {
  private cells: Uint8Array;
  private turn: Side = "player";
  private winner: Winner = null;
  private mustContinue: number | null = null;
  /** Remaining Peek turns (last-move trail vision). */
  private peekLeft: Record<Side, number> = { player: 0, cpu: 0 };
  private lastGlimpse: Side | null = null;
  /** Cells glowing / revealed while Peek is active. */
  private peekCells: Record<Side, number[]> = { player: [], cpu: [] };
  /** Last completed hop per side. */
  private lastMove: Record<Side, Move | null> = { player: null, cpu: null };
  /** Full trail for the side’s latest turn (includes multi-jumps). */
  private lastTrail: Record<Side, number[]> = { player: [], cpu: [] };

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
    if (snap.peekCells) {
      m.peekCells = {
        player: [...(snap.peekCells.player ?? [])],
        cpu: [...(snap.peekCells.cpu ?? [])],
      };
    }
    if (snap.lastMove) {
      m.lastMove = { player: snap.lastMove.player ?? null, cpu: snap.lastMove.cpu ?? null };
    }
    if (snap.lastTrail) {
      m.lastTrail = {
        player: [...(snap.lastTrail.player ?? [])],
        cpu: [...(snap.lastTrail.cpu ?? [])],
      };
    } else if (snap.lastMove) {
      m.lastTrail = {
        player: snap.lastMove.player ? moveTrailCells(snap.lastMove.player) : [],
        cpu: snap.lastMove.cpu ? moveTrailCells(snap.lastMove.cpu) : [],
      };
    }
    return m;
  }

  get state(): CheckState & {
    peekLeft: Record<Side, number>;
    lastGlimpse: Side | null;
    glimpseCost: number;
    peekFeeWei: bigint;
    peekCells: Record<Side, number[]>;
    lastMove: Record<Side, Move | null>;
    lastTrail: Record<Side, number[]>;
  } {
    return {
      cells: this.cells.slice(),
      turn: this.turn,
      winner: this.winner,
      mustContinue: this.mustContinue,
      peekLeft: { ...this.peekLeft },
      lastGlimpse: this.lastGlimpse,
      glimpseCost: GLIMPSE_COST,
      peekFeeWei: PEEK_FEE_WEI,
      peekCells: { player: [...this.peekCells.player], cpu: [...this.peekCells.cpu] },
      lastMove: { player: this.lastMove.player, cpu: this.lastMove.cpu },
      lastTrail: { player: [...this.lastTrail.player], cpu: [...this.lastTrail.cpu] },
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
      peekCells: { player: [...this.peekCells.player], cpu: [...this.peekCells.cpu] },
      lastMove: { player: this.lastMove.player, cpu: this.lastMove.cpu },
      lastTrail: { player: [...this.lastTrail.player], cpu: [...this.lastTrail.cpu] },
    };
  }

  /** Board as seen by one seat (fog + optional Peek trail). */
  visibleFor(viewer: Side): Uint8Array {
    return fogView(this.cells, viewer, this.peekLeft[viewer] > 0 ? this.peekCells[viewer] : []);
  }

  /** Guests: bird's-eye — full board, no fog. */
  visibleForGuest(): Uint8Array {
    return fogViewGuest(this.cells);
  }

  /**
   * Paid Peek: reveal opponent’s last move trail (from / to / capture).
   * Yellow glow in UI; on-chain encrypted games also pay Sepolia + FHE.allow those cells.
   */
  castGlimpse(side: Side): { cost: number; notify: string; cells: number[] } {
    if (this.winner) throw new Error("match over");
    if (this.peekLeft[side] > 0) throw new Error("Peek already active");
    const other = side === "player" ? "cpu" : "player";
    const lm = this.lastMove[other];
    const trail =
      this.lastTrail[other].length > 0
        ? [...this.lastTrail[other]]
        : lm
          ? moveTrailCells(lm)
          : [];
    if (!lm || trail.length === 0) {
      throw new Error("No opponent move to Peek yet — wait for them to move first.");
    }
    this.peekCells[side] = trail;
    this.peekLeft[side] = 1;
    this.lastGlimpse = side;
    return {
      cost: GLIMPSE_COST,
      cells: trail,
      notify: `${side === "player" ? "Player 1" : "Player 2"} paid to Peek the last move trail. ${other === "player" ? "Player 1" : "Player 2"} can see that notice.`,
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

    const continuing = this.mustContinue !== null;
    const piece = this.cells[move.from]! as Cell;
    this.cells[move.from] = 0;
    if (move.capture !== null) this.cells[move.capture] = 0;
    const landed = promote(piece, move.to);
    this.cells[move.to] = landed;
    this.lastMove[side] = { from: move.from, to: move.to, capture: move.capture };
    const hopTrail = moveTrailCells(move);
    this.lastTrail[side] = continuing
      ? [...new Set([...this.lastTrail[side], ...hopTrail])]
      : hopTrail;

    if (move.capture !== null) {
      const more = legalMoves(this.cells, side, move.to).filter((m) => m.capture !== null);
      if (more.length > 0) {
        this.mustContinue = move.to;
        this.finishIfNeeded();
        return;
      }
    }
    this.mustContinue = null;
    // Peek lasts one full turn for the caster, then trail glow ends
    if (this.peekLeft[side] > 0) {
      this.peekLeft[side] -= 1;
      if (this.peekLeft[side] <= 0) this.peekCells[side] = [];
    }
    this.turn = side === "player" ? "cpu" : "player";
    this.finishIfNeeded();
  }

  /**
   * CPU turn: capture-aware heuristic, auto-resolves multi-jumps.
   * Returns every hop applied so the server can persist a full Peek trail.
   */
  cpuMove(): Move[] {
    if (this.winner || this.turn !== "cpu") return [];
    const hops: Move[] = [];
    const first = legalMoves(this.cells, "cpu", this.mustContinue);
    if (first.length === 0) {
      this.winner = "player";
      return [];
    }
    const pick = pickCpuMove(this.cells, "cpu", first);
    this.apply(pick, "cpu");
    hops.push(pick);
    while (!this.winner && this.turn === "cpu" && this.mustContinue !== null) {
      const more = legalMoves(this.cells, "cpu", this.mustContinue);
      if (more.length === 0) break;
      const next = pickCpuMove(this.cells, "cpu", more);
      this.apply(next, "cpu");
      hops.push(next);
    }
    return hops;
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
