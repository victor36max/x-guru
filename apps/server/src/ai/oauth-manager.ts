import type {
  AuthEvent,
  AuthInteraction,
  AuthPrompt,
  AuthRedirectRequest,
  AuthType,
  LoginOptions,
  Models,
} from "@earendil-works/pi-ai";
import { randomUUID } from "node:crypto";
import { ValidationError } from "../http-utils.js";
import { OAuthCallbackRegistry, type OAuthCallbackResponse } from "./oauth-callback.js";
import {
  type InternalAttempt,
  type OAuthAttemptListener,
  awaitPromptOnAttempt,
  isTerminalStatus,
  snapshotAttempt,
  toPublicEvent,
} from "./oauth-events.js";
import type { OAuthAttemptEvent, OAuthAttemptSnapshot } from "./types.js";

export type { OAuthAttemptListener };
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_RETAINED_ATTEMPTS = 50;

export interface OAuthManagerOptions {
  readonly getModels: () => Models;
  readonly getDeviceId: () => string;
  readonly now: () => Date;
  readonly attemptTimeoutMs?: number;
  readonly publicCallbackOrigin?: string;
}

export class OAuthAttemptManager {
  private readonly attempts = new Map<string, InternalAttempt>();
  private readonly callbacks = new OAuthCallbackRegistry();
  private readonly options: OAuthManagerOptions;
  private readonly timeoutMs: number;

  public constructor(options: OAuthManagerOptions) {
    this.options = options;
    this.timeoutMs = options.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
  }

  private emit(attempt: InternalAttempt, event: OAuthAttemptEvent): void {
    attempt.notices.push(event);
    for (const listener of Array.from(attempt.listeners)) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber failures so a broken SSE client cannot abort an in-flight OAuth login
        // or skip notifying other active subscribers.
      }
    }
  }

  private clearAttemptResources(attempt: InternalAttempt): void {
    if (attempt.timeoutHandle !== null) {
      clearTimeout(attempt.timeoutHandle);
      attempt.timeoutHandle = null;
    }
    if (attempt.pendingPrompt !== null) {
      const pending = attempt.pendingPrompt;
      attempt.pendingPrompt = null;
      pending.cleanup();
      pending.reject(new Error("OAuth login ended"));
    }
    for (const state of attempt.registeredStates) {
      this.callbacks.releaseState(state);
    }
    attempt.registeredStates.clear();
  }

  private pruneOldAttempts(): void {
    if (this.attempts.size <= MAX_RETAINED_ATTEMPTS) {
      return;
    }
    for (const [id, entry] of this.attempts) {
      if (isTerminalStatus(entry.status)) {
        this.attempts.delete(id);
        if (this.attempts.size <= MAX_RETAINED_ATTEMPTS) {
          break;
        }
      }
    }
  }

  private createInteraction(
    attempt: InternalAttempt,
    callbackOrigin: string | undefined,
  ): AuthInteraction {
    return {
      signal: attempt.abortController.signal,
      notify: (event: AuthEvent) => {
        if (!isTerminalStatus(attempt.status)) {
          this.emit(attempt, toPublicEvent(event));
        }
      },
      prompt: (prompt: AuthPrompt) =>
        awaitPromptOnAttempt(attempt, prompt, (evt) => {
          this.emit(attempt, evt);
        }),
      catchRedirect: (request: AuthRedirectRequest) => {
        const origin = this.options.publicCallbackOrigin ?? callbackOrigin;
        const registered =
          origin !== undefined && origin.trim().length > 0
            ? this.callbacks.register(request, origin)
            : undefined;
        if (registered !== undefined && request.state !== undefined) {
          const trimmedState = request.state.trim();
          if (trimmedState.length > 0) {
            attempt.registeredStates.add(trimmedState);
          }
        }
        return Promise.resolve(registered);
      },
    };
  }

  private runLoginInBackground(
    attempt: InternalAttempt,
    models: Models,
    callbackOrigin: string | undefined,
  ): void {
    const interaction = this.createInteraction(attempt, callbackOrigin);
    const loginOptions: LoginOptions = {
      getDeviceId: () => this.options.getDeviceId(),
      agentName: "X-Guru",
    };

    void models
      .login(attempt.providerId, attempt.authType, interaction, loginOptions)
      .then(() => {
        if (!isTerminalStatus(attempt.status)) {
          attempt.status = "done";
          this.clearAttemptResources(attempt);
          this.emit(attempt, {
            type: "done",
            providerId: attempt.providerId,
            authKind: attempt.authType,
          });
        }
        return null;
      })
      .catch((error: unknown) => {
        if (!isTerminalStatus(attempt.status)) {
          const message = error instanceof Error ? error.message : String(error);
          const cancelled = attempt.abortController.signal.aborted;
          attempt.status = cancelled ? "cancelled" : "error";
          attempt.error = message;
          this.clearAttemptResources(attempt);
          this.emit(attempt, { type: "error", message, cancelled });
        }
      });
  }

  public startAttempt(
    providerId: string,
    authType: AuthType = "oauth",
    callbackOrigin?: string,
  ): OAuthAttemptSnapshot {
    const models = this.options.getModels();
    const provider = models.getProvider(providerId);
    if (provider === undefined) {
      throw new ValidationError(`Unknown AI provider: ${providerId}`);
    }
    const authMethod = authType === "oauth" ? provider.auth.oauth : provider.auth.apiKey;
    if (authMethod === undefined || authMethod.login === undefined) {
      throw new ValidationError(`Provider "${provider.id}" does not support ${authType} sign-in.`);
    }

    this.pruneOldAttempts();
    const attemptId = randomUUID();
    const nowDate = this.options.now();
    const abortController = new AbortController();

    const attempt: InternalAttempt = {
      attemptId,
      providerId: provider.id,
      authType,
      abortController,
      createdAt: nowDate.toISOString(),
      expiresAt: new Date(nowDate.getTime() + this.timeoutMs).toISOString(),
      status: "working",
      error: null,
      pendingPrompt: null,
      notices: [],
      listeners: new Set(),
      registeredStates: new Set(),
      timeoutHandle: setTimeout(() => {
        if (!isTerminalStatus(attempt.status)) {
          attempt.status = "error";
          attempt.error = "OAuth sign-in attempt timed out.";
          attempt.abortController.abort(new Error(attempt.error));
          this.clearAttemptResources(attempt);
          this.emit(attempt, { type: "error", message: attempt.error });
        }
      }, this.timeoutMs),
    };

    this.attempts.set(attemptId, attempt);
    this.runLoginInBackground(attempt, models, callbackOrigin);
    return snapshotAttempt(attempt);
  }

  public getAttempt(attemptId: string): OAuthAttemptSnapshot | undefined {
    const attempt = this.attempts.get(attemptId);
    return attempt === undefined ? undefined : snapshotAttempt(attempt);
  }

  public subscribe(
    attemptId: string,
    listener: OAuthAttemptListener,
  ): { readonly snapshot: OAuthAttemptSnapshot; readonly unsubscribe: () => void } | null {
    const attempt = this.attempts.get(attemptId);
    if (attempt === undefined) {
      return null;
    }
    const snapshot = snapshotAttempt(attempt);
    attempt.listeners.add(listener);
    return {
      snapshot,
      unsubscribe: () => {
        attempt.listeners.delete(listener);
      },
    };
  }

  public answerPrompt(attemptId: string, value: string, promptId?: string): OAuthAttemptSnapshot {
    const attempt = this.attempts.get(attemptId);
    if (attempt === undefined) {
      throw new ValidationError(`OAuth attempt not found: ${attemptId}`);
    }
    if (isTerminalStatus(attempt.status)) {
      throw new ValidationError(
        `OAuth attempt ${attemptId} has already ended (${attempt.status}).`,
      );
    }
    const pending = attempt.pendingPrompt;
    if (pending === null) {
      throw new ValidationError(`OAuth attempt ${attemptId} is not waiting for input.`);
    }
    if (
      promptId !== undefined &&
      promptId.trim().length > 0 &&
      pending.prompt.promptId !== promptId
    ) {
      throw new ValidationError("Prompt ID mismatch — prompt was superseded.");
    }
    if (pending.prompt.type === "select" && !pending.prompt.options.some((o) => o.id === value)) {
      throw new ValidationError(`Invalid selection option: ${value}`);
    }
    attempt.pendingPrompt = null;
    attempt.status = "working";
    pending.resolve(value);
    return snapshotAttempt(attempt);
  }

  public cancelAttempt(attemptId: string): OAuthAttemptSnapshot {
    const attempt = this.attempts.get(attemptId);
    if (attempt === undefined) {
      throw new ValidationError(`OAuth attempt not found: ${attemptId}`);
    }
    if (!isTerminalStatus(attempt.status)) {
      attempt.status = "cancelled";
      attempt.error = "Login cancelled by user.";
      attempt.abortController.abort(new Error(attempt.error));
      this.clearAttemptResources(attempt);
      this.emit(attempt, { type: "error", message: attempt.error, cancelled: true });
    }
    return snapshotAttempt(attempt);
  }

  public handleCallback(requestUrl: string): OAuthCallbackResponse {
    return this.callbacks.handleCallback(requestUrl);
  }

  public closeAll(): void {
    for (const attempt of this.attempts.values()) {
      if (!isTerminalStatus(attempt.status)) {
        attempt.status = "cancelled";
        attempt.error = "Server shutting down.";
        attempt.abortController.abort(new Error(attempt.error));
      }
      this.clearAttemptResources(attempt);
      attempt.listeners.clear();
    }
    this.callbacks.closeAll();
  }
}
