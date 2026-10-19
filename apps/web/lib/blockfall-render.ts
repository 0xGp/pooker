import { tetris } from "@skill-arena/engine";
import { BLOCK } from "../components/icons";

type Game = InstanceType<typeof tetris.TetrisGame>;
type Piece = tetris.Piece;

const PIECE_COLORS: readonly (readonly [string, string, string])[] = [
  BLOCK.I,
  BLOCK.J,
  BLOCK.L,
  BLOCK.O,
  BLOCK.S,
  BLOCK.T,
  BLOCK.Z,
];

const FIELD_BG = "#f4f7fb";
const GRID = "#e1e7ef";
const OUTLINE = "rgba(24, 33, 45, 0.55)";

export const VISIBLE_ROWS = tetris.BOARD_HEIGHT - tetris.HIDDEN_ROWS;

/** Sizes a canvas for crisp drawing on high-DPI screens and returns a context in CSS pixels. */
export function prepareCanvas(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  const dpr = Math.max(1, Math.round(window.devicePixelRatio || 1));
  if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

function drawCell(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, piece: number): void {
  const [base, light, dark] = PIECE_COLORS[piece]!;
  const edge = Math.max(2, Math.round(size / 8));
  ctx.fillStyle = base;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = light;
  ctx.fillRect(x, y, size, edge);
  ctx.fillRect(x, y, edge, size);
  ctx.fillStyle = dark;
  ctx.fillRect(x, y + size - edge, size, edge);
  ctx.fillRect(x + size - edge, y, edge, size);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
}

function drawGhostCell(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, piece: number): void {
  const [, , dark] = PIECE_COLORS[piece]!;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 2]);
  ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
  ctx.setLineDash([]);
}

export function drawField(ctx: CanvasRenderingContext2D, game: Game, cell: number): void {
  const width = tetris.BOARD_WIDTH * cell;
  const height = VISIBLE_ROWS * cell;
  ctx.fillStyle = FIELD_BG;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 1; x < tetris.BOARD_WIDTH; x++) {
    ctx.moveTo(x * cell + 0.5, 0);
    ctx.lineTo(x * cell + 0.5, height);
  }
  for (let y = 1; y < VISIBLE_ROWS; y++) {
    ctx.moveTo(0, y * cell + 0.5);
    ctx.lineTo(width, y * cell + 0.5);
  }
  ctx.stroke();

  const board = game.board;
  for (let row = tetris.HIDDEN_ROWS; row < tetris.BOARD_HEIGHT; row++) {
    for (let x = 0; x < tetris.BOARD_WIDTH; x++) {
      const v = board[row * tetris.BOARD_WIDTH + x]!;
      if (v !== 0) drawCell(ctx, x * cell, (row - tetris.HIDDEN_ROWS) * cell, cell, v - 1);
    }
  }

  if (game.over) return;
  const p = game.active;
  const cells = tetris.pieceCells(p.type, p.rotation);
  const ghostY = game.ghostY();
  for (let i = 0; i < cells.length; i += 2) {
    const row = ghostY + cells[i + 1]!;
    if (row >= tetris.HIDDEN_ROWS && ghostY !== p.y) {
      drawGhostCell(ctx, (p.x + cells[i]!) * cell, (row - tetris.HIDDEN_ROWS) * cell, cell, p.type);
    }
  }
  for (let i = 0; i < cells.length; i += 2) {
    const row = p.y + cells[i + 1]!;
    if (row >= tetris.HIDDEN_ROWS) drawCell(ctx, (p.x + cells[i]!) * cell, (row - tetris.HIDDEN_ROWS) * cell, cell, p.type);
  }
}

/** Draws one piece centred in a box of `boxW` x `boxH` CSS pixels starting at `top`. */
export function drawPreviewPiece(
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  top: number,
  boxW: number,
  boxH: number,
  cell: number,
  dimmed = false,
): void {
  const cells = tetris.pieceCells(piece, 0);
  let minX = 9;
  let maxX = 0;
  let minY = 9;
  let maxY = 0;
  for (let i = 0; i < cells.length; i += 2) {
    minX = Math.min(minX, cells[i]!);
    maxX = Math.max(maxX, cells[i]!);
    minY = Math.min(minY, cells[i + 1]!);
    maxY = Math.max(maxY, cells[i + 1]!);
  }
  const w = (maxX - minX + 1) * cell;
  const h = (maxY - minY + 1) * cell;
  const ox = Math.round((boxW - w) / 2) - minX * cell;
  const oy = top + Math.round((boxH - h) / 2) - minY * cell;
  ctx.globalAlpha = dimmed ? 0.4 : 1;
  for (let i = 0; i < cells.length; i += 2) drawCell(ctx, ox + cells[i]! * cell, oy + cells[i + 1]! * cell, cell, piece);
  ctx.globalAlpha = 1;
}

export function clearPanel(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = FIELD_BG;
  ctx.fillRect(0, 0, width, height);
}
