import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { ServerContext } from "../context.js";
import type { ServerSseEvent } from "../events-bus.js";

export function createEventsRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/snapshot", (c) => c.json(ctx.computeLiveSnapshot(), 200))
    .get("/stream", (c) => {
      const once = c.req.query("once") === "1";
      return streamSSE(c, async (stream) => {
        let closed = false;
        let finishWait: (() => void) | null = null;
        let unsubscribe: (() => void) | null = null;

        const finish = () => {
          if (!closed) {
            closed = true;
            unsubscribe?.();
            finishWait?.();
          }
        };

        if (!once) {
          unsubscribe = ctx.eventBus.subscribe((evt: ServerSseEvent) => {
            if (!closed) {
              void stream.writeSSE({
                id: evt.id,
                event: evt.event,
                data: JSON.stringify({ ...evt.data, timestamp: evt.timestamp }),
              });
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

        if (once || closed) {
          return;
        }
        await new Promise<void>((resolve) => {
          finishWait = resolve;
        });
      });
    });
}
