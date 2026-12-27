import type { BeforeToolCallContext, BeforeToolCallResult } from "@earendil-works/pi-agent-core";
import { normalizeChapterNumber } from "@x-guru/core/playbook";
import { XGURU_AGENT_TOOL_NAMES, resolveConfinedChartOutPath } from "./tools/index.js";

const ALLOWED_TOOL_NAMES = new Set<string>(XGURU_AGENT_TOOL_NAMES);

const FORBIDDEN_AUTONOMOUS_PATTERN =
  /(?:auto_?post|auto_?reply|auto_?dm|publish_?tweet|send_?dm|post_?tweet|bash|shell|exec|read_?file|write_?file|edit_?file)/iu;

const FORBIDDEN_POST_ACTIONS = new Set(["publish", "auto_publish", "post_to_x", "send_tweet"]);
const FORBIDDEN_REPLY_ACTIONS = new Set(["auto_reply", "send_reply", "send_dm", "auto_dm"]);
const FORBIDDEN_UI_STAGE_KEYS = ["autoPublish", "publish", "autoQueue", "lock"] as const;
const FORBIDDEN_UI_STAGE_TARGETS = new Set(["publish", "queue", "auto_publish"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkHitlActionPolicy(
  toolName: string,
  args: Record<string, unknown>,
): BeforeToolCallResult | undefined {
  const action = typeof args["action"] === "string" ? args["action"].toLowerCase() : "";
  if (toolName === "xguru_post_workflow" && FORBIDDEN_POST_ACTIONS.has(action)) {
    return {
      block: true,
      reason: `HITL policy blocked xguru_post_workflow action "${action}": the agent may never publish or auto-post to X.`,
    };
  }
  if (toolName === "xguru_reply_tools" && FORBIDDEN_REPLY_ACTIONS.has(action)) {
    return {
      block: true,
      reason: `HITL policy blocked xguru_reply_tools action "${action}": the agent may never auto-reply or auto-DM on X.`,
    };
  }
  if (toolName === "xguru_ui_stage_studio") {
    const target = typeof args["target"] === "string" ? args["target"].toLowerCase() : "";
    if (
      FORBIDDEN_UI_STAGE_TARGETS.has(target) ||
      FORBIDDEN_UI_STAGE_KEYS.some((key) => args[key] === true)
    ) {
      return {
        block: true,
        reason:
          "HITL policy blocked xguru_ui_stage_studio autonomous flag/target: UI staging may only populate editable content for human review (never publish, queue, or lock).",
      };
    }
  }
  return undefined;
}

function checkConfinementPolicy(
  toolName: string,
  args: Record<string, unknown>,
  getDataDir: () => string,
): BeforeToolCallResult | undefined {
  if (toolName === "xguru_chart_render") {
    const rawOutPath = args["outPath"];
    if (typeof rawOutPath === "string" && rawOutPath.trim().length > 0) {
      try {
        resolveConfinedChartOutPath(getDataDir(), rawOutPath);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          block: true,
          reason: `HITL confinement blocked xguru_chart_render outPath: ${message}`,
        };
      }
    }
  }
  if (toolName === "xguru_playbook_read_chapter") {
    const rawChapter = args["chapter"];
    if (typeof rawChapter === "string" || typeof rawChapter === "number") {
      try {
        normalizeChapterNumber(rawChapter);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { block: true, reason: `Playbook confinement blocked chapter input: ${message}` };
      }
    }
  }
  return undefined;
}

export function evaluateAgentBeforeToolCall(
  context: BeforeToolCallContext,
  getDataDir: () => string,
): BeforeToolCallResult | undefined {
  const toolName = context.toolCall.name;
  if (!ALLOWED_TOOL_NAMES.has(toolName) || FORBIDDEN_AUTONOMOUS_PATTERN.test(toolName)) {
    return {
      block: true,
      reason: `HITL policy blocked tool "${toolName}": only registered read-only/HITL xguru_* tools are permitted (zero shell, filesystem, or autonomous X write tools).`,
    };
  }
  const args = isRecord(context.args) ? context.args : {};
  return (
    checkHitlActionPolicy(toolName, args) ?? checkConfinementPolicy(toolName, args, getDataDir)
  );
}
