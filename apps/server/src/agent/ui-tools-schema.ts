import { randomUUID } from "node:crypto";
import type { ServerContext } from "../context.js";
import type { AgentUiCommandAction, AgentUiCommandEnvelope } from "../events-bus.js";

export const XGURU_UI_ROUTES = [
  "/",
  "/studio",
  "/radar",
  "/vault",
  "/lab",
  "/calibration",
  "/settings",
] as const;

export type XguruUiRoute = (typeof XGURU_UI_ROUTES)[number];

export const XGURU_UI_STUDIO_TARGETS = ["composer", "intro", "hooks", "starter", "chart"] as const;

export type XguruUiStudioTarget = (typeof XGURU_UI_STUDIO_TARGETS)[number];

export const XGURU_UI_PANELS = [
  "publish_gate",
  "ship_or_trash",
  "provider_settings",
  "command_palette",
] as const;

export type XguruUiPanel = (typeof XGURU_UI_PANELS)[number];

export const XGURU_UI_FOCUS_KINDS = [
  "story",
  "post",
  "quote_candidate",
  "crm_contact",
  "repair_row",
  "experiment",
] as const;

export type XguruUiFocusKind = (typeof XGURU_UI_FOCUS_KINDS)[number];

export const XGURU_UI_CONTEXT_MODES = ["calibration_step", "quest_day", "studio_mode"] as const;

export type XguruUiContextMode = (typeof XGURU_UI_CONTEXT_MODES)[number];

export const XGURU_UI_NOTIFY_TONES = ["info", "success", "warning"] as const;

export type XguruUiNotifyTone = (typeof XGURU_UI_NOTIFY_TONES)[number];

export const XGURU_UI_STUDIO_MODES = [
  "composer",
  "hooks",
  "intro",
  "list_cleaner",
  "visual_canvas",
  "story_series",
  "v2_studio",
  "multiplier",
  "queue",
] as const;

export type XguruUiStudioMode = (typeof XGURU_UI_STUDIO_MODES)[number];

export const XGURU_UI_WORKSPACE_TABS: Readonly<Record<XguruUiRoute, readonly string[]>> = {
  "/": [],
  "/studio": XGURU_UI_STUDIO_MODES,
  "/radar": ["trains", "rooms", "why"],
  "/vault": ["interview", "stories", "identity", "matrix"],
  "/lab": ["batches", "funnels", "repair", "health", "monetization"],
  "/calibration": ["1", "2", "3", "4"],
  "/settings": ["account", "xapi", "ai-providers", "providers", "byok", "windows"],
};

export const XGURU_UI_TOOL_NAMES = [
  "xguru_ui_navigate",
  "xguru_ui_stage_studio",
  "xguru_ui_open_panel",
  "xguru_ui_focus_item",
  "xguru_ui_set_context",
  "xguru_ui_notify",
] as const;

export type XguruUiToolName = (typeof XGURU_UI_TOOL_NAMES)[number];

export interface AgentUiCommandReplayMeta extends AgentUiCommandEnvelope {
  readonly replayLabel: string;
}

export interface UiAgentToolDeps {
  readonly ctx: ServerContext;
  readonly sessionId?: string | null;
}

export const ROUTE_LABELS: Readonly<Record<XguruUiRoute, string>> = {
  "/": "Today",
  "/studio": "Studio",
  "/radar": "Radar & Rooms",
  "/vault": "Vault",
  "/lab": "Lab",
  "/calibration": "Calibration",
  "/settings": "Settings",
};

export const PANEL_LABELS: Readonly<Record<XguruUiPanel, string>> = {
  publish_gate: "Open Publish Gate",
  ship_or_trash: "Review Ship-or-Trash",
  provider_settings: "Open Provider Settings",
  command_palette: "Open Command Palette",
};

export const FOCUS_LABELS: Readonly<Record<XguruUiFocusKind, string>> = {
  story: "Jump to Story",
  post: "Jump to Post",
  quote_candidate: "Jump to Quote Candidate",
  crm_contact: "Jump to Contact",
  repair_row: "Jump to Repair Row",
  experiment: "Jump to Experiment",
};

export const STUDIO_TARGET_LABELS: Readonly<Record<XguruUiStudioTarget, string>> = {
  composer: "Open in Studio",
  intro: "Stage 4-Line Intro",
  hooks: "Stage Hooks in Studio",
  starter: "Stage Starter in Studio",
  chart: "Open Chart in Studio",
};

export function emitUiCommand(
  deps: UiAgentToolDeps,
  action: AgentUiCommandAction,
  payload: Readonly<Record<string, unknown>>,
  replayLabel: string,
  summary: string,
) {
  const commandId = `uic_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const issuedAt = deps.ctx.now().toISOString();
  const sessionId = deps.sessionId ?? null;
  const envelope: AgentUiCommandEnvelope = {
    commandId,
    action,
    payload,
    sessionId,
    issuedAt,
  };
  deps.ctx.eventBus.publishUiCommand(envelope);
  const uiCommand: AgentUiCommandReplayMeta = { ...envelope, replayLabel };
  return {
    ok: true,
    dispatched: true,
    deliveredToClients: deps.ctx.eventBus.subscriberCount(),
    summary,
    uiCommand,
  };
}

export function normalizeNonEmptyLines(
  lines: readonly string[] | undefined,
  fallbackContent: string | undefined,
  maxLines: number,
  label: string,
): readonly string[] {
  const fallbackList = fallbackContent === undefined ? [] : fallbackContent.split(/\r?\n/u);
  const rawList = lines ?? fallbackList;
  const cleaned = rawList.map((line) => line.trim()).filter((line) => line.length > 0);
  if (cleaned.length === 0) {
    throw new Error(`Staging ${label} requires at least one non-empty line.`);
  }
  if (cleaned.length > maxLines) {
    throw new Error(`Staging ${label} accepts at most ${String(maxLines)} lines.`);
  }
  return cleaned;
}

export function parseBoundedInt(
  raw: string | number,
  min: number,
  max: number,
  label: string,
): number {
  const numeric = typeof raw === "number" ? raw : Number(raw.trim());
  if (!Number.isInteger(numeric) || numeric < min || numeric > max) {
    throw new Error(
      `${label} must be an integer between ${String(min)} and ${String(max)} (received "${String(raw)}").`,
    );
  }
  return numeric;
}

export function normalizeStageStudioPayload(args: {
  readonly target: XguruUiStudioTarget;
  readonly content?: string;
  readonly lines?: readonly string[];
  readonly starterId?: string;
  readonly chartAssetId?: string;
  readonly title?: string;
}): Readonly<Record<string, unknown>> {
  const title = args.title?.trim();
  const baseTitle = title === undefined || title.length === 0 ? {} : { title };
  if (args.target === "composer") {
    const content = args.content?.trim() ?? "";
    if (content.length === 0) {
      throw new Error('Staging target "composer" requires non-empty content.');
    }
    return { target: "composer", content, ...baseTitle };
  }
  if (args.target === "intro") {
    return {
      target: "intro",
      lines: normalizeNonEmptyLines(args.lines, args.content, 4, "4-line intro"),
      ...baseTitle,
    };
  }
  if (args.target === "hooks") {
    return {
      target: "hooks",
      lines: normalizeNonEmptyLines(args.lines, args.content, 5, "5-line hooks"),
      ...baseTitle,
    };
  }
  if (args.target === "starter") {
    const starterId = args.starterId?.trim() ?? "";
    if (starterId.length === 0) {
      throw new Error('Staging target "starter" requires a non-empty starterId.');
    }
    const content = args.content?.trim();
    const contentPart = content === undefined || content.length === 0 ? {} : { content };
    return { target: "starter", starterId, ...contentPart, ...baseTitle };
  }
  const chartAssetId = args.chartAssetId?.trim() ?? "";
  if (chartAssetId.length === 0) {
    throw new Error('Staging target "chart" requires a non-empty chartAssetId.');
  }
  return { target: "chart", chartAssetId, ...baseTitle };
}

export function normalizeNotifyAction(
  action:
    | {
        readonly label: string;
        readonly route?: XguruUiRoute;
        readonly copyText?: string;
      }
    | undefined,
):
  | { readonly label: string; readonly route?: XguruUiRoute; readonly copyText?: string }
  | undefined {
  if (action === undefined) {
    return undefined;
  }
  const label = action.label.trim();
  const hasRoute = action.route !== undefined;
  const hasCopy = action.copyText !== undefined && action.copyText.length > 0;
  if (label.length === 0) {
    throw new Error("Notification action label must be non-empty.");
  }
  if (hasRoute === hasCopy) {
    throw new Error("Notification action must specify exactly one of route or copyText.");
  }
  return hasRoute ? { label, route: action.route } : { label, copyText: action.copyText };
}
