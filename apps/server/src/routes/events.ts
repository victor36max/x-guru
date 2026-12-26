import { type Context, Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { ServerContext } from "../context.js";
import type { ServerSseEvent } from "../events-bus.js";
import { asQueryString, queryValidator } from "../http-utils.js";

function streamEventsResponse(ctx: ServerContext, c: Context, once: boolean) {
  return streamSSE(c, async (stream) => {
    let closed = false;
    let finishWait: (() => void) | null = null;
    let unsubscribe: (() => void) | null = null;

    const finish = () => {
      if (!closed) {
        closed = true;
        unsubscribe?.();
        unsubscribe = null;
        c.req.raw.signal.removeEventListener("abort", finish);
        finishWait?.();
        finishWait = null;
      }
    };

    try {
      if (!once) {
        unsubscribe = ctx.eventBus.subscribe((evt: ServerSseEvent) => {
          if (!closed) {
            void stream
              .writeSSE({
                id: evt.id,
                event: evt.event,
                data: JSON.stringify({ ...evt.data, timestamp: evt.timestamp }),
              })
              .catch(finish);
          }
        });
        stream.onAbort(finish);
        c.req.raw.signal.addEventListener("abort", finish, { once: true });
      }
      await stream.writeSSE({
        id: "0",
        event: "connected",
        data: JSON.stringify(ctx.computeLiveSnapshot()),
      });
      if (!once && !closed) {
        await new Promise<void>((resolve) => {
          finishWait = resolve;
        });
      }
    } finally {
      finish();
    }
  });
}

export function createEventsRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/snapshot", (c) => c.json(ctx.computeLiveSnapshot(), 200))
    .get(
      "/stream",
      queryValidator((q): { readonly once?: string } => ({ once: asQueryString(q, "once") })),
      (c) => streamEventsResponse(ctx, c, c.req.valid("query").once === "1"),
    );
}
