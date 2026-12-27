export type AgentServiceErrorKind =
  | "bad_request"
  | "not_found"
  | "conflict"
  | "provider_not_configured";

export class AgentServiceError extends Error {
  readonly kind: AgentServiceErrorKind;
  readonly code: string;

  constructor(kind: AgentServiceErrorKind, message: string, code?: string) {
    super(message);
    this.name = "AgentServiceError";
    this.kind = kind;
    this.code = code ?? kind;
  }
}

export function createAgentBadRequestError(
  message: string,
  code = "bad_request",
): AgentServiceError {
  return new AgentServiceError("bad_request", message, code);
}

export function createAgentNotFoundError(sessionId: string): AgentServiceError {
  return new AgentServiceError("not_found", `Agent session "${sessionId}" not found.`);
}

export function createAgentConflictError(message: string): AgentServiceError {
  return new AgentServiceError("conflict", message);
}

export function createAgentProviderNotConfiguredError(
  message = "No AI provider or model is configured yet. Open Settings -> AI Providers & Subscriptions to sign in with OAuth, add an API key, or configure a custom endpoint.",
): AgentServiceError {
  return new AgentServiceError("provider_not_configured", message, "ai_provider_not_configured");
}
