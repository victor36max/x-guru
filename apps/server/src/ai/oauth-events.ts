import type { AuthEvent, AuthPrompt, AuthType } from "@earendil-works/pi-ai";
import { randomUUID } from "node:crypto";
import type {
  OAuthAttemptEvent,
  OAuthAttemptSnapshot,
  OAuthAttemptStatus,
  PublicAuthPrompt,
} from "./types.js";

export type OAuthAttemptListener = (event: OAuthAttemptEvent) => void;

export interface PendingPromptControl {
  readonly prompt: PublicAuthPrompt;
  readonly resolve: (value: string) => void;
  readonly reject: (error: Error) => void;
  readonly cleanup: () => void;
}

export interface InternalAttempt {
  readonly attemptId: string;
  readonly providerId: string;
  readonly authType: AuthType;
  readonly abortController: AbortController;
  readonly createdAt: string;
  readonly expiresAt: string;
  status: OAuthAttemptStatus;
  error: string | null;
  pendingPrompt: PendingPromptControl | null;
  readonly notices: OAuthAttemptEvent[];
  readonly listeners: Set<OAuthAttemptListener>;
  readonly registeredStates: Set<string>;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
}

export function toPublicPrompt(promptId: string, prompt: AuthPrompt): PublicAuthPrompt {
  if (prompt.type === "select") {
    return {
      promptId,
      type: "select",
      message: prompt.message,
      options: prompt.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        description: opt.description,
      })),
      default: prompt.default,
    };
  }
  return {
    promptId,
    type: prompt.type,
    message: prompt.message,
    placeholder: prompt.placeholder,
  };
}

export function toPublicEvent(event: AuthEvent): OAuthAttemptEvent {
  if (event.type === "auth_url") {
    return { type: "auth_url", url: event.url, instructions: event.instructions };
  }
  if (event.type === "device_code") {
    return {
      type: "device_code",
      userCode: event.userCode,
      verificationUri: event.verificationUri,
      verificationUriComplete: event.verificationUriComplete,
      intervalSeconds: event.intervalSeconds,
      expiresInSeconds: event.expiresInSeconds,
    };
  }
  if (event.type === "info") {
    return {
      type: "info",
      message: event.message,
      links: event.links?.map((l) => ({ url: l.url, label: l.label })),
    };
  }
  return { type: "progress", message: event.message };
}

export function isTerminalStatus(status: OAuthAttemptStatus): boolean {
  return status === "done" || status === "error" || status === "cancelled";
}

export function snapshotAttempt(attempt: InternalAttempt): OAuthAttemptSnapshot {
  return {
    attemptId: attempt.attemptId,
    providerId: attempt.providerId,
    authType: attempt.authType,
    status: attempt.status,
    pendingPrompt: attempt.pendingPrompt?.prompt ?? null,
    notices: [...attempt.notices],
    error: attempt.error,
    createdAt: attempt.createdAt,
    expiresAt: attempt.expiresAt,
  };
}

export function awaitPromptOnAttempt(
  attempt: InternalAttempt,
  prompt: AuthPrompt,
  emit: (event: OAuthAttemptEvent) => void,
): Promise<string> {
  if (attempt.abortController.signal.aborted || prompt.signal?.aborted === true) {
    return Promise.reject(new Error("Prompt aborted"));
  }
  const promptId = randomUUID();
  const publicPrompt = toPublicPrompt(promptId, prompt);

  return new Promise<string>((resolve, reject) => {
    const onAbort = () => {
      if (attempt.pendingPrompt?.prompt.promptId === promptId) {
        attempt.pendingPrompt = null;
        if (!isTerminalStatus(attempt.status)) {
          attempt.status = "working";
        }
      }
      cleanup();
      reject(new Error("Prompt cancelled"));
    };
    const cleanup = () => {
      prompt.signal?.removeEventListener("abort", onAbort);
      attempt.abortController.signal.removeEventListener("abort", onAbort);
    };
    prompt.signal?.addEventListener("abort", onAbort, { once: true });
    attempt.abortController.signal.addEventListener("abort", onAbort, { once: true });

    attempt.pendingPrompt = {
      prompt: publicPrompt,
      resolve: (value: string) => {
        cleanup();
        resolve(value);
      },
      reject: (error: Error) => {
        cleanup();
        reject(error);
      },
      cleanup,
    };
    attempt.status = "waiting_prompt";
    emit({ type: "prompt", prompt: publicPrompt });
  });
}
