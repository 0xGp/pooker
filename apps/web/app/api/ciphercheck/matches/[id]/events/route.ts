import { subscribeMatch } from "../../../../../../server/cc-bus";
import { getMatchView } from "../../../../../../server/ciphercheck-match";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET SSE — live match + chat pulses for a seat. */
export async function GET(request: Request, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const seatToken = request.headers.get("x-seat-token") ?? new URL(request.url).searchParams.get("seatToken");
  if (!seatToken) {
    return new Response(JSON.stringify({ error: "Missing x-seat-token." }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  const probe = getMatchView(id, seatToken);
  if (!probe.ok) {
    return new Response(JSON.stringify({ error: probe.error }), {
      status: probe.status,
      headers: { "content-type": "application/json" },
    });
  }

  const stream = new ReadableStream({
    start(controller) {
      const enc = new TextEncoder();
      const send = (data: unknown) => {
        controller.enqueue(enc.encode(`data: ${JSON.stringify(data)}\n\n`));
      };
      send({ type: "hello", matchId: id, moveN: probe.moveN });
      const unsub = subscribeMatch(id, (event) => {
        try {
          send(event);
        } catch {
          unsub();
        }
      });
      const ping = setInterval(() => {
        try {
          controller.enqueue(enc.encode(`: ping\n\n`));
        } catch {
          clearInterval(ping);
          unsub();
        }
      }, 15_000);
      request.signal.addEventListener("abort", () => {
        clearInterval(ping);
        unsub();
        try {
          controller.close();
        } catch {
          /* closed */
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
