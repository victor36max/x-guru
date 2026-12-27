import type { AuthType } from "@earendil-works/pi-ai";
import { Hono } from "hono";
import { type OAuthAttemptEvent, isTerminalStatus } from "../ai/index.js";
import type { ServerContext } from "../context.js";
import {
  asOptString,
  asQueryString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
  parseEnum,
  queryValidator,
} from "../http-utils.js";

const AUTH_TYPES: readonly AuthType[] = ["oauth", "api_key"];

export interface StartAuthRequest {
  readonly providerId: string;
  readonly authType?: AuthType;
}

export interface AnswerAuthRequest {
  readonly value: string;
  readonly promptId?: string;
}

function formatSseFrame(event: OAuthAttemptEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

function isTerminalEvent(event: OAuthAttemptEvent): boolean {
  return event.type === "done" || event.type === "error";
}

function extractRequestOrigin(rawUrl: string): string | undefined {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return undefined;
  }
}

function closeStreamQuietly(controller: ReadableStreamDefaultController<Uint8Array>): void {
  try {
    controller.close();
  } catch {
    // Stream may already be closed.
  }
}

function enqueueSseNotice(
  controller: ReadableStreamDefaultController<Uint8Array>,
  encoder: TextEncoder,
  event: OAuthAttemptEvent,
  closeStream: () => void,
): void {
  try {
    controller.enqueue(encoder.encode(formatSseFrame(event)));
  } catch {
    closeStream();
    return;
  }
  if (isTerminalEvent(event)) {
    closeStream();
  }
}

function wireSseStreamController(
  controller: ReadableStreamDefaultController<Uint8Array>,
  ai: ReturnType<ServerContext["getAi"]>,
  attemptId: string,
  signal: AbortSignal,
  once: boolean,
  onCloseRef: (fn: (() => void) | null) => void,
): void {
  const encoder = new TextEncoder();
  let closed = false;
  let unsubscribe: (() => void) | null = null;
  const closeStream = () => {
    if (closed) {
      return;
    }
    closed = true;
    signal.removeEventListener("abort", closeStream);
    unsubscribe?.();
    unsubscribe = null;
    onCloseRef(null);
    closeStreamQuietly(controller);
  };
  const sendEvent = (event: OAuthAttemptEvent) => {
    if (!closed) {
      enqueueSseNotice(controller, encoder, event, closeStream);
    }
  };
  const sub = ai.subscribeAuthAttempt(attemptId, sendEvent);
  if (sub === null) {
    closeStream();
    return;
  }
  unsubscribe = sub.unsubscribe;
  onCloseRef(closeStream);
  for (const notice of sub.snapshot.notices) {
    sendEvent(notice);
    if (closed) {
      return;
    }
  }
  if (once || isTerminalStatus(sub.snapshot.status)) {
    closeStream();
    return;
  }
  signal.addEventListener("abort", closeStream, { once: true });
}

function createAuthStreamResponse(
  ctx: ServerContext,
  attemptId: string,
  signal: AbortSignal,
  once: boolean,
): Response | null {
  const ai = ctx.getAi();
  if (ai.getAuthAttempt(attemptId) === undefined) {
    return null;
  }
  let closeStream: (() => void) | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      wireSseStreamController(controller, ai, attemptId, signal, once, (fn) => {
        closeStream = fn;
      });
    },
    cancel() {
      closeStream?.();
      closeStream = null;
    },
  });
  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

function createAuthStartAndStreamRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/start",
      jsonValidator<StartAuthRequest>((body) => ({
        providerId: asRequiredString(body, "providerId"),
        authType: parseEnum(asOptString(body, "authType"), AUTH_TYPES, "authType") ?? "oauth",
      })),
      (c) => {
        try {
          const input = c.req.valid("json");
          const origin = extractRequestOrigin(c.req.url);
          return c.json(
            { attempt: ctx.getAi().startAuth(input.providerId, input.authType, origin) },
            201,
          );
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .get(
      "/stream/:attemptId",
      queryValidator((q): { readonly once?: string } => ({ once: asQueryString(q, "once") })),
      (c) => {
        const resp = createAuthStreamResponse(
          ctx,
          c.req.param("attemptId"),
          c.req.raw.signal,
          c.req.valid("query").once === "1",
        );
        return resp ?? c.json({ error: "OAuth attempt not found." }, 404);
      },
    );
}

export function createAiAuthRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createAuthStartAndStreamRoutes(ctx))
    .post(
      "/answer/:attemptId",
      jsonValidator<AnswerAuthRequest>((body) => ({
        value: asRequiredString(body, "value"),
        promptId: asOptString(body, "promptId"),
      })),
      (c) => {
        try {
          const input = c.req.valid("json");
          const attempt = ctx
            .getAi()
            .answerAuthPrompt(c.req.param("attemptId"), input.value, input.promptId);
          return c.json({ attempt }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post("/cancel/:attemptId", (c) => {
      try {
        return c.json({ attempt: ctx.getAi().cancelAuthAttempt(c.req.param("attemptId")) }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
