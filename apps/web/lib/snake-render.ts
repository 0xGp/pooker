import { snake } from "@skill-arena/engine";

type Game = InstanceType<typeof snake.SnakeGame>;

const FIELD_BG = "#f4f7fb";
const GRID = "#e6ecf3";
const BODY = "#2f6fd0";
const BODY_EDGE = "#24498c";
const HEAD = "#123f87";
const EYE = "#ffffff";
const APPLE = "#f39a1e";
const APPLE_DARK = "#b86a0b";
const CRASH = "#c0392b";

export const SNAKE_CELL = 16;

/** Draws one frame of Snake on a cell grid. */
export function drawSnake(ctx: CanvasRenderingContext2D, game: Game, cell = SNAKE_CELL): void {
  const width = snake.COLS * cell;
  const height = snake.ROWS * cell;
  ctx.fillStyle = FIELD_BG;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = GRID;
  for (let x = cell; x < width; x += cell) ctx.fillRect(x, 0, 1, height);
  for (let y = cell; y < height; y += cell) ctx.fillRect(0, y, width, 1);

  if (game.apple >= 0) {
    const ax = (game.apple % snake.COLS) * cell;
    const ay = ((game.apple / snake.COLS) | 0) * cell;
    ctx.fillStyle = APPLE_DARK;
    ctx.fillRect(ax + 3, ay + 3, cell - 6, cell - 6);
    ctx.fillStyle = APPLE;
    ctx.fillRect(ax + 3, ay + 3, cell - 8, cell - 8);
  }

  const body = game.body();
  for (let i = body.length - 1; i >= 0; i--) {
    const c = body[i]!;
    const x = (c % snake.COLS) * cell;
    const y = ((c / snake.COLS) | 0) * cell;
    ctx.fillStyle = BODY_EDGE;
    ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    ctx.fillStyle = i === 0 ? (game.over === "crash" ? CRASH : HEAD) : BODY;
    ctx.fillRect(x + 2, y + 2, cell - 5, cell - 5);
  }

  const head = body[0];
  if (head === undefined) return;
  const hx = (head % snake.COLS) * cell;
  const hy = ((head / snake.COLS) | 0) * cell;
  const q = cell / 4;
  // Two eyes on the side the snake is facing.
  const eyes: Record<snake.Dir, [number, number, number, number]> = {
    [snake.Dir.Up]: [q, q, 3 * q - 2, q],
    [snake.Dir.Right]: [3 * q - 2, q, 3 * q - 2, 3 * q - 2],
    [snake.Dir.Down]: [q, 3 * q - 2, 3 * q - 2, 3 * q - 2],
    [snake.Dir.Left]: [q, q, q, 3 * q - 2],
  };
  const [x1, y1, x2, y2] = eyes[game.dir];
  ctx.fillStyle = EYE;
  ctx.fillRect(hx + x1, hy + y1, 2, 2);
  ctx.fillRect(hx + x2, hy + y2, 2, 2);
}
