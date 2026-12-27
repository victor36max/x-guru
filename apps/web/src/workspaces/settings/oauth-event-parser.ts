import type { OAuthAttemptEventDto, OAuthAttemptSnapshotDto, PublicAuthPromptDto } from "../../lib";

export interface OAuthAuthUrlState {
  readonly url: string;
  readonly instructions: string | null;
}

export interface OAuthDeviceCodeState {
  readonly userCode: string;
  readonly verificationUri: string;
  readonly verificationUriComplete: string | null;
  readonly expiresAtMs: number | null;
}

export interface OAuthInfoNote {
  readonly message: string;
  readonly links: readonly { readonly url: string; readonly label?: string }[];
}

export type OAuthUiPhase = "idle" | "starting" | "working" | "waiting_prompt" | "done" | "error";

export interface OAuthAttemptState {
  readonly phase: OAuthUiPhase;
  readonly attemptId: string | null;
  readonly authUrl: OAuthAuthUrlState | null;
  readonly deviceCode: OAuthDeviceCodeState | null;
  readonly pendingPrompt: PublicAuthPromptDto | null;
  readonly progressMessage: string | null;
  readonly infoNote: OAuthInfoNote | null;
  readonly errorMessage: string | null;
  readonly secondsRemaining: number | null;
  readonly answering: boolean;
}

export const INITIAL_OAUTH_STATE: OAuthAttemptState = {
  phase: "idle",
  attemptId: null,
  authUrl: null,
  deviceCode: null,
  pendingPrompt: null,
  progressMessage: null,
  infoNote: null,
  errorMessage: null,
  secondsRemaining: null,
  answering: false,
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function parseSelectOptions(
  raw: unknown,
):
  | readonly { readonly id: string; readonly label: string; readonly description?: string }[]
  | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const out: { readonly id: string; readonly label: string; readonly description?: string }[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item["id"] !== "string" || typeof item["label"] !== "string") {
      return null;
    }
    out.push({
      id: item["id"],
      label: item["label"],
      description: typeof item["description"] === "string" ? item["description"] : undefined,
    });
  }
  return out;
}

function parsePublicPrompt(raw: unknown): PublicAuthPromptDto | null {
  if (!isRecord(raw) || typeof raw["promptId"] !== "string" || typeof raw["message"] !== "string") {
    return null;
  }
  const type = raw["type"];
  if (type === "text" || type === "secret" || type === "manual_code") {
    return {
      promptId: raw["promptId"],
      type,
      message: raw["message"],
      placeholder: typeof raw["placeholder"] === "string" ? raw["placeholder"] : undefined,
    };
  }
  if (type === "select") {
    const options = parseSelectOptions(raw["options"]);
    if (options === null) {
      return null;
    }
    return {
      promptId: raw["promptId"],
      type: "select",
      message: raw["message"],
      options,
      default: typeof raw["default"] === "string" ? raw["default"] : undefined,
    };
  }
  return null;
}

function parseDeviceOrAuthEvent(raw: Record<string, unknown>): OAuthAttemptEventDto | null {
  if (raw["type"] === "auth_url" && typeof raw["url"] === "string") {
    return {
      type: "auth_url",
      url: raw["url"],
      instructions: typeof raw["instructions"] === "string" ? raw["instructions"] : undefined,
    };
  }
  if (
    raw["type"] === "device_code" &&
    typeof raw["userCode"] === "string" &&
    typeof raw["verificationUri"] === "string"
  ) {
    return {
      type: "device_code",
      userCode: raw["userCode"],
      verificationUri: raw["verificationUri"],
      verificationUriComplete:
        typeof raw["verificationUriComplete"] === "string"
          ? raw["verificationUriComplete"]
          : undefined,
      intervalSeconds:
        typeof raw["intervalSeconds"] === "number" ? raw["intervalSeconds"] : undefined,
      expiresInSeconds:
        typeof raw["expiresInSeconds"] === "number" ? raw["expiresInSeconds"] : undefined,
    };
  }
  return null;
}

function parseInfoLinks(
  raw: unknown,
): readonly { readonly url: string; readonly label?: string }[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const links: { readonly url: string; readonly label?: string }[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item["url"] !== "string") {
      continue;
    }
    const trimmedUrl = item["url"].trim();
    if (!/^https?:\/\//iu.test(trimmedUrl)) {
      continue;
    }
    const rawLabel = typeof item["label"] === "string" ? item["label"].trim() : "";
    links.push(rawLabel.length > 0 ? { url: trimmedUrl, label: rawLabel } : { url: trimmedUrl });
  }
  return links.length > 0 ? links : undefined;
}

function parseStatusOrTerminalEvent(raw: Record<string, unknown>): OAuthAttemptEventDto | null {
  if (raw["type"] === "progress" && typeof raw["message"] === "string") {
    return { type: "progress", message: raw["message"] };
  }
  if (raw["type"] === "info" && typeof raw["message"] === "string") {
    const links = parseInfoLinks(raw["links"]);
    return links === undefined
      ? { type: "info", message: raw["message"] }
      : { type: "info", message: raw["message"], links };
  }
  if (raw["type"] === "prompt") {
    const prompt = parsePublicPrompt(raw["prompt"]);
    return prompt === null ? null : { type: "prompt", prompt };
  }
  if (
    raw["type"] === "done" &&
    typeof raw["providerId"] === "string" &&
    (raw["authKind"] === "oauth" || raw["authKind"] === "api_key")
  ) {
    return { type: "done", providerId: raw["providerId"], authKind: raw["authKind"] };
  }
  if (raw["type"] === "error" && typeof raw["message"] === "string") {
    return {
      type: "error",
      message: raw["message"],
      cancelled: typeof raw["cancelled"] === "boolean" ? raw["cancelled"] : undefined,
    };
  }
  return null;
}

export function parseOAuthEventPayload(rawJson: string): OAuthAttemptEventDto | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isRecord(parsed)) {
      return null;
    }
    return parseDeviceOrAuthEvent(parsed) ?? parseStatusOrTerminalEvent(parsed);
  } catch {
    return null;
  }
}

export function applyOAuthEvent(
  prev: OAuthAttemptState,
  event: OAuthAttemptEventDto,
): OAuthAttemptState {
  if (event.type === "auth_url") {
    return {
      ...prev,
      phase: prev.phase === "starting" ? "working" : prev.phase,
      authUrl: { url: event.url, instructions: event.instructions ?? null },
    };
  }
  if (event.type === "device_code") {
    const expiresAtMs =
      event.expiresInSeconds !== undefined && event.expiresInSeconds > 0
        ? Date.now() + event.expiresInSeconds * 1000
        : null;
    return {
      ...prev,
      phase: prev.phase === "starting" ? "working" : prev.phase,
      deviceCode: {
        userCode: event.userCode,
        verificationUri: event.verificationUri,
        verificationUriComplete: event.verificationUriComplete ?? null,
        expiresAtMs,
      },
      secondsRemaining: event.expiresInSeconds ?? null,
    };
  }
  if (event.type === "info") {
    return { ...prev, infoNote: { message: event.message, links: event.links ?? [] } };
  }
  if (event.type === "progress") {
    return { ...prev, progressMessage: event.message };
  }
  if (event.type === "prompt") {
    return { ...prev, phase: "waiting_prompt", pendingPrompt: event.prompt, errorMessage: null };
  }
  if (event.type === "done") {
    return { ...prev, phase: "done", pendingPrompt: null, errorMessage: null };
  }
  return { ...prev, phase: "error", pendingPrompt: null, errorMessage: event.message };
}

export function applyInitialSnapshot(snapshot: OAuthAttemptSnapshotDto): OAuthAttemptState {
  let next: OAuthAttemptState = {
    ...INITIAL_OAUTH_STATE,
    phase: "working",
    attemptId: snapshot.attemptId,
    errorMessage: snapshot.error,
  };
  for (const notice of snapshot.notices) {
    if (notice.type === "prompt") {
      continue;
    }
    next = applyOAuthEvent(next, notice);
  }
  if (snapshot.status === "done") {
    return { ...next, phase: "done", pendingPrompt: null, errorMessage: null };
  }
  if (snapshot.status === "error" || snapshot.status === "cancelled") {
    return {
      ...next,
      phase: "error",
      pendingPrompt: null,
      errorMessage: snapshot.error ?? next.errorMessage,
    };
  }
  if (snapshot.status === "waiting_prompt" && snapshot.pendingPrompt !== null) {
    return { ...next, phase: "waiting_prompt", pendingPrompt: snapshot.pendingPrompt };
  }
  return { ...next, phase: "working", pendingPrompt: null };
}
