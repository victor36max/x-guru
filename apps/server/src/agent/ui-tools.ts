import { arr, int, obj, oneOf, opt, str, union } from "@earendil-works/pi-schema";
import { type XguruAgentTool, defineXguruTool } from "./tools/helpers.js";
import {
  FOCUS_LABELS,
  PANEL_LABELS,
  ROUTE_LABELS,
  STUDIO_TARGET_LABELS,
  type UiAgentToolDeps,
  XGURU_UI_CONTEXT_MODES,
  XGURU_UI_FOCUS_KINDS,
  XGURU_UI_NOTIFY_TONES,
  XGURU_UI_PANELS,
  XGURU_UI_ROUTES,
  XGURU_UI_STUDIO_MODES,
  XGURU_UI_STUDIO_TARGETS,
  XGURU_UI_WORKSPACE_TABS,
  emitUiCommand,
  normalizeNotifyAction,
  normalizeStageStudioPayload,
  parseBoundedInt,
} from "./ui-tools-schema.js";

export * from "./ui-tools-schema.js";

function makeNavigateTool(deps: UiAgentToolDeps): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_ui_navigate",
    label: "Navigate App Workspace",
    description:
      "Navigate the live X-Guru app to a workspace route and optional sub-tab without stealing focus from the Ask Agent input.",
    parameters: obj({
      route: oneOf(XGURU_UI_ROUTES, { description: "Target X-Guru workspace route." }),
      tab: opt(str({ minLength: 1, description: "Optional sub-tab inside the target workspace." })),
    }),
    run: (args) => {
      const tab = args.tab?.trim();
      if (tab !== undefined && tab.length > 0) {
        const allowedTabs = XGURU_UI_WORKSPACE_TABS[args.route];
        if (!allowedTabs.includes(tab)) {
          const validDesc =
            allowedTabs.length === 0 ? "none" : allowedTabs.map((t) => `"${t}"`).join(", ");
          throw new Error(
            `Tab "${tab}" is not valid for route "${args.route}". Allowed tabs: ${validDesc}.`,
          );
        }
      }
      const hasTab = tab !== undefined && tab.length > 0;
      const payload = hasTab ? { route: args.route, tab } : { route: args.route };
      const label = hasTab
        ? `Open ${ROUTE_LABELS[args.route]} (${tab})`
        : `Open ${ROUTE_LABELS[args.route]}`;
      return emitUiCommand(
        deps,
        "navigate",
        payload,
        label,
        `Navigated app to ${args.route}${hasTab ? ` (${tab})` : ""}.`,
      );
    },
  });
}

function makeStageStudioTool(deps: UiAgentToolDeps): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_ui_stage_studio",
    label: "Stage Editable Content in Studio",
    description:
      "Stage editable draft copy, 4-line intro lines, 5 hooks, a Ch 21 starter, or a chart preview into Studio. Strict HITL: NEVER publishes, queues, or locks without human edit and click.",
    parameters: obj({
      target: oneOf(XGURU_UI_STUDIO_TARGETS, {
        description: "Studio editing surface to populate.",
      }),
      content: opt(str({ description: "Editable text body for composer or starter prefill." })),
      lines: opt(
        arr(str(), {
          minItems: 1,
          maxItems: 5,
          description: "Up to 4 lines for intro or up to 5 lines for hooks.",
        }),
      ),
      starterId: opt(str({ minLength: 1, description: "Ch 21 Post Starter ID to stage." })),
      chartAssetId: opt(
        str({ minLength: 1, description: "Visual asset ID or chart kind to preview in Studio." }),
      ),
      title: opt(str({ minLength: 1, description: "Optional human-readable label for staging." })),
    }),
    run: (args) =>
      emitUiCommand(
        deps,
        "stage_studio",
        normalizeStageStudioPayload(args),
        STUDIO_TARGET_LABELS[args.target],
        `Staged editable ${args.target} content in Studio for human review (not published or queued).`,
      ),
  });
}

function makeOpenPanelTool(deps: UiAgentToolDeps): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_ui_open_panel",
    label: "Open App Panel or Dialog",
    description:
      "Open a human-review dialog or panel (publish_gate, ship_or_trash, provider_settings, or command_palette). Strict HITL: never submits or auto-publishes.",
    parameters: obj({
      panel: oneOf(XGURU_UI_PANELS, { description: "Target UI panel or dialog to open." }),
      postId: opt(
        str({
          minLength: 1,
          description: "Optional post ID to load before opening publish_gate or ship_or_trash.",
        }),
      ),
    }),
    run: (args) => {
      const postId = args.postId?.trim();
      const payload =
        postId === undefined || postId.length === 0
          ? { panel: args.panel }
          : { panel: args.panel, postId };
      return emitUiCommand(
        deps,
        "open_panel",
        payload,
        PANEL_LABELS[args.panel],
        `Opened ${args.panel} panel for human review.`,
      );
    },
  });
}

function makeFocusItemTool(deps: UiAgentToolDeps): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_ui_focus_item",
    label: "Focus & Highlight Workspace Item",
    description:
      "Scroll to and highlight a story, post, quote candidate, CRM contact, repair row, or experiment with a Midnight Transit beacon ring.",
    parameters: obj({
      kind: oneOf(XGURU_UI_FOCUS_KINDS, { description: "Kind of workspace item to focus." }),
      id: str({ minLength: 1, description: "Identifier of the item to scroll into view." }),
    }),
    run: (args) => {
      const id = args.id.trim();
      if (id.length === 0) {
        throw new Error("xguru_ui_focus_item requires a non-empty id.");
      }
      return emitUiCommand(
        deps,
        "focus_item",
        { kind: args.kind, id },
        FOCUS_LABELS[args.kind],
        `Focused ${args.kind} "${id}" in the workspace.`,
      );
    },
  });
}

function makeSetContextTool(deps: UiAgentToolDeps): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_ui_set_context",
    label: "Set Active Workspace Context",
    description:
      "Switch the active Calibration step (1..4), Day 1–30 Quest day (1..30), or Studio sub-mode.",
    parameters: obj({
      mode: oneOf(XGURU_UI_CONTEXT_MODES, { description: "Context dimension to update." }),
      value: union([str({ minLength: 1 }), int()], {
        description: "Calibration step (1..4), Quest day (1..30), or Studio tab mode.",
      }),
    }),
    run: (args) => {
      if (args.mode === "calibration_step") {
        const step = parseBoundedInt(args.value, 1, 4, "calibration_step");
        return emitUiCommand(
          deps,
          "set_context",
          { mode: "calibration_step", value: step },
          `Jump to Calibration Step ${String(step)}`,
          `Switched Calibration wizard to step ${String(step)}.`,
        );
      }
      if (args.mode === "quest_day") {
        const day = parseBoundedInt(args.value, 1, 30, "quest_day");
        return emitUiCommand(
          deps,
          "set_context",
          { mode: "quest_day", value: day },
          `Jump to Quest Day ${String(day)}`,
          `Focused Day ${String(day)} in the 30-Day Quest.`,
        );
      }
      const modeValue = typeof args.value === "string" ? args.value.trim() : String(args.value);
      if (!(XGURU_UI_STUDIO_MODES as readonly string[]).includes(modeValue)) {
        throw new Error(
          `Invalid studio_mode "${modeValue}". Allowed: ${XGURU_UI_STUDIO_MODES.join(", ")}.`,
        );
      }
      return emitUiCommand(
        deps,
        "set_context",
        { mode: "studio_mode", value: modeValue },
        `Open Studio (${modeValue})`,
        `Switched Studio mode to "${modeValue}".`,
      );
    },
  });
}

function makeNotifyTool(deps: UiAgentToolDeps): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_ui_notify",
    label: "Show Accessible App Notification",
    description:
      "Display an accessible inline toast notification (info, success, or warning) with an optional route jump or copy-to-clipboard action.",
    parameters: obj({
      tone: oneOf(XGURU_UI_NOTIFY_TONES, { description: "Visual & semantic tone of the notice." }),
      title: str({ minLength: 1, maxLength: 160, description: "Short notification headline." }),
      detail: opt(str({ maxLength: 500, description: "Optional supporting detail." })),
      action: opt(
        obj({
          label: str({ minLength: 1, maxLength: 60, description: "Clickable action button text." }),
          route: opt(oneOf(XGURU_UI_ROUTES, { description: "Optional route to open on click." })),
          copyText: opt(
            str({ minLength: 1, maxLength: 4000, description: "Optional text to copy on click." }),
          ),
        }),
      ),
    }),
    run: (args) => {
      const title = args.title.trim();
      if (title.length === 0) {
        throw new Error("xguru_ui_notify requires a non-empty title.");
      }
      const detail = args.detail?.trim();
      const normalizedAction = normalizeNotifyAction(args.action);
      const detailPart = detail === undefined || detail.length === 0 ? {} : { detail };
      const actionPart = normalizedAction === undefined ? {} : { action: normalizedAction };
      return emitUiCommand(
        deps,
        "notify",
        { tone: args.tone, title, ...detailPart, ...actionPart },
        normalizedAction?.label ?? "Show Notice",
        `Displayed ${args.tone} notification: "${title}".`,
      );
    },
  });
}

export function createUiAgentTools(deps: UiAgentToolDeps): XguruAgentTool[] {
  return [
    makeNavigateTool(deps),
    makeStageStudioTool(deps),
    makeOpenPanelTool(deps),
    makeFocusItemTool(deps),
    makeSetContextTool(deps),
    makeNotifyTool(deps),
  ];
}
