import { pong } from "@skill-arena/engine";

type Game = InstanceType<typeof pong.PongGame>;

const COURT = "#f4f7fb";
const LINE = "#c5d4ea";
const PADDLE = "#24498c";
const BALL = "#f39a1e";

export const PADDLE_SCALE = 2;

/** Draws one frame of Paddle Duel. Coordinates in the engine are subpixels. */
export function drawPaddle(ctx: CanvasRenderingContext2D, game: Game, scale = PADDLE_SCALE): void {
  const width = pong.FIELD_PX_W * scale;
  const height = pong.FIELD_PX_H * scale;
  ctx.fillStyle = COURT;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = LINE;
  const dash = 4 * scale;
  const x = ((width / 2) | 0) - scale;
  for (let y = dash; y < height; y += dash * 2) ctx.fillRect(x, y, scale * 2, dash);

  const px = (sub: number) => (sub / pong.SUB) * scale;
  ctx.fillStyle = PADDLE;
  ctx.fillRect(px(pong.PLAYER_X), px(game.playerY), px(pong.PADDLE_W), px(pong.PADDLE_H));
  ctx.fillRect(px(pong.AI_X), px(game.aiY), px(pong.PADDLE_W), px(pong.PADDLE_H));
  ctx.fillStyle = BALL;
  ctx.fillRect(px(game.ballX), px(game.ballY), px(pong.BALL), px(pong.BALL));
}
