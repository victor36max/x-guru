export const AGENT_UI_ROUTES = [
  "/",
  "/studio",
  "/radar",
  "/vault",
  "/lab",
  "/calibration",
  "/settings",
] as const;

export type AgentUiRoute = (typeof AGENT_UI_ROUTES)[number];

export const AGENT_UI_STUDIO_TARGETS = ["composer", "intro", "hooks", "starter", "chart"] as const;
export type AgentUiStudioTarget = (typeof AGENT_UI_STUDIO_TARGETS)[number];

export const AGENT_UI_PANELS = [
  "publish_gate",
  "ship_or_trash",
  "provider_settings",
  "command_palette",
] as const;
export type AgentUiPanel = (typeof AGENT_UI_PANELS)[number];

export const AGENT_UI_FOCUS_KINDS = [
  "story",
  "post",
  "quote_candidate",
  "crm_contact",
  "repair_row",
  "experiment",
] as const;
export type AgentUiFocusKind = (typeof AGENT_UI_FOCUS_KINDS)[number];

export const AGENT_UI_CONTEXT_MODES = ["calibration_step", "quest_day", "studio_mode"] as const;
export type AgentUiContextMode = (typeof AGENT_UI_CONTEXT_MODES)[number];

export const AGENT_UI_NOTIFY_TONES = ["info", "success", "warning"] as const;
export type AgentUiNotifyTone = (typeof AGENT_UI_NOTIFY_TONES)[number];

export type AgentUiCommandAction =
  | "navigate"
  | "stage_studio"
  | "open_panel"
  | "focus_item"
  | "set_context"
  | "notify";

export interface AgentUiCommandEnvelope {
  readonly commandId: string;
  readonly action: AgentUiCommandAction;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly sessionId: string | null;
  readonly issuedAt: string;
  readonly replayLabel?: string;
}

export interface NavigateCommandPayload {
  readonly route: AgentUiRoute;
  readonly tab?: string;
}

export interface StageStudioCommandPayload {
  readonly target: AgentUiStudioTarget;
  readonly content?: string;
  readonly lines?: readonly string[];
  readonly starterId?: string;
  readonly chartAssetId?: string;
  readonly title?: string;
}

export interface OpenPanelCommandPayload {
  readonly panel: AgentUiPanel;
  readonly postId?: string;
}

export interface FocusItemCommandPayload {
  readonly kind: AgentUiFocusKind;
  readonly id: string;
}

export interface SetContextCommandPayload {
  readonly mode: AgentUiContextMode;
  readonly value: string | number;
}

export interface NotifyActionPayload {
  readonly label: string;
  readonly route?: AgentUiRoute;
  readonly copyText?: string;
}

export interface NotifyCommandPayload {
  readonly tone: AgentUiNotifyTone;
  readonly title: string;
  readonly detail?: string;
  readonly action?: NotifyActionPayload;
}

interface ParsedCommandBase {
  readonly commandId: string;
  readonly sessionId: string | null;
  readonly issuedAt: string;
  readonly replayLabel?: string;
}

export type ParsedAgentUiCommand =
  | (ParsedCommandBase & { readonly action: "navigate"; readonly payload: NavigateCommandPayload })
  | (ParsedCommandBase & {
      readonly action: "stage_studio";
      readonly payload: StageStudioCommandPayload;
    })
  | (ParsedCommandBase & {
      readonly action: "open_panel";
      readonly payload: OpenPanelCommandPayload;
    })
  | (ParsedCommandBase & {
      readonly action: "focus_item";
      readonly payload: FocusItemCommandPayload;
    })
  | (ParsedCommandBase & {
      readonly action: "set_context";
      readonly payload: SetContextCommandPayload;
    })
  | (ParsedCommandBase & { readonly action: "notify"; readonly payload: NotifyCommandPayload });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<const T extends readonly string[]>(value: unknown, list: T): value is T[number] {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

function asNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseNavigatePayload(raw: Record<string, unknown>): NavigateCommandPayload | null {
  if (!isOneOf(raw["route"], AGENT_UI_ROUTES)) {
    return null;
  }
  const tab = asNonEmptyString(raw["tab"]);
  return tab === undefined ? { route: raw["route"] } : { route: raw["route"], tab };
}

function parseStageStudioPayload(raw: Record<string, unknown>): StageStudioCommandPayload | null {
  if (!isOneOf(raw["target"], AGENT_UI_STUDIO_TARGETS)) {
    return null;
  }
  const rawLines = raw["lines"];
  const lines = Array.isArray(rawLines)
    ? rawLines.filter((item): item is string => typeof item === "string")
    : undefined;
  const content = typeof raw["content"] === "string" ? raw["content"] : undefined;
  const starterId = asNonEmptyString(raw["starterId"]);
  const chartAssetId = asNonEmptyString(raw["chartAssetId"]);
  const title = asNonEmptyString(raw["title"]);
  return {
    target: raw["target"],
    ...(content === undefined ? {} : { content }),
    ...(lines === undefined ? {} : { lines }),
    ...(starterId === undefined ? {} : { starterId }),
    ...(chartAssetId === undefined ? {} : { chartAssetId }),
    ...(title === undefined ? {} : { title }),
  };
}

function parseOpenPanelPayload(raw: Record<string, unknown>): OpenPanelCommandPayload | null {
  if (!isOneOf(raw["panel"], AGENT_UI_PANELS)) {
    return null;
  }
  const postId = asNonEmptyString(raw["postId"]);
  return postId === undefined ? { panel: raw["panel"] } : { panel: raw["panel"], postId };
}

function parseFocusItemPayload(raw: Record<string, unknown>): FocusItemCommandPayload | null {
  if (!isOneOf(raw["kind"], AGENT_UI_FOCUS_KINDS)) {
    return null;
  }
  const id = asNonEmptyString(raw["id"]);
  return id === undefined ? null : { kind: raw["kind"], id };
}

function parseSetContextPayload(raw: Record<string, unknown>): SetContextCommandPayload | null {
  if (!isOneOf(raw["mode"], AGENT_UI_CONTEXT_MODES)) {
    return null;
  }
  const value = raw["value"];
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }
  return { mode: raw["mode"], value };
}

function parseNotifyAction(raw: unknown): NotifyActionPayload | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const label = asNonEmptyString(raw["label"]);
  if (label === undefined) {
    return undefined;
  }
  const route = isOneOf(raw["route"], AGENT_UI_ROUTES) ? raw["route"] : undefined;
  const copyText = asNonEmptyString(raw["copyText"]);
  if (route === undefined && copyText === undefined) {
    return undefined;
  }
  return route === undefined ? { label, copyText } : { label, route };
}

function parseNotifyPayload(raw: Record<string, unknown>): NotifyCommandPayload | null {
  if (!isOneOf(raw["tone"], AGENT_UI_NOTIFY_TONES)) {
    return null;
  }
  const title = asNonEmptyString(raw["title"]);
  if (title === undefined) {
    return null;
  }
  const detail = asNonEmptyString(raw["detail"]);
  const action = parseNotifyAction(raw["action"]);
  return {
    tone: raw["tone"],
    title,
    ...(detail === undefined ? {} : { detail }),
    ...(action === undefined ? {} : { action }),
  };
}

function parseCommandByAction(
  base: ParsedCommandBase,
  action: unknown,
  payload: Record<string, unknown>,
): ParsedAgentUiCommand | null {
  if (action === "navigate") {
    const parsed = parseNavigatePayload(payload);
    return parsed === null ? null : { ...base, action, payload: parsed };
  }
  if (action === "stage_studio") {
    const parsed = parseStageStudioPayload(payload);
    return parsed === null ? null : { ...base, action, payload: parsed };
  }
  if (action === "open_panel") {
    const parsed = parseOpenPanelPayload(payload);
    return parsed === null ? null : { ...base, action, payload: parsed };
  }
  if (action === "focus_item") {
    const parsed = parseFocusItemPayload(payload);
    return parsed === null ? null : { ...base, action, payload: parsed };
  }
  if (action === "set_context") {
    const parsed = parseSetContextPayload(payload);
    return parsed === null ? null : { ...base, action, payload: parsed };
  }
  if (action === "notify") {
    const parsed = parseNotifyPayload(payload);
    return parsed === null ? null : { ...base, action, payload: parsed };
  }
  return null;
}

export function parseAgentUiCommandEnvelope(raw: unknown): ParsedAgentUiCommand | null {
  if (!isRecord(raw)) {
    return null;
  }
  const commandId = asNonEmptyString(raw["commandId"]);
  const issuedAt = asNonEmptyString(raw["issuedAt"]);
  const rawSessionId = raw["sessionId"];
  const sessionId =
    rawSessionId === null || rawSessionId === undefined
      ? null
      : typeof rawSessionId === "string"
        ? rawSessionId
        : null;
  const payload = raw["payload"];
  if (commandId === undefined || issuedAt === undefined || !isRecord(payload)) {
    return null;
  }
  const replayLabel = asNonEmptyString(raw["replayLabel"]);
  const base: ParsedCommandBase = {
    commandId,
    sessionId,
    issuedAt,
    ...(replayLabel === undefined ? {} : { replayLabel }),
  };
  return parseCommandByAction(base, raw["action"], payload);
}
