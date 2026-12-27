import { XGURU_UI_TOOL_NAMES, createUiAgentTools } from "../ui-tools.js";
import { createDomainAgentTools } from "./domain.js";
import type { AgentToolDeps, XguruAgentTool } from "./helpers.js";
import { createPlaybookAgentTools } from "./playbook.js";
import { createXApiAgentTools } from "./xapi.js";

export const XGURU_DOMAIN_TOOL_NAMES = [
  "xguru_status",
  "xguru_today",
  "xguru_audit_sf",
  "xguru_profile_audit",
  "xguru_sync_preview",
  "xguru_interview",
  "xguru_stories",
  "xguru_topics_set",
  "xguru_intro",
  "xguru_starters",
  "xguru_hooks_lab",
  "xguru_lint_post",
  "xguru_polish_human",
  "xguru_post_workflow",
  "xguru_chart_render",
  "xguru_quote_coach",
  "xguru_reply_tools",
  "xguru_v2_mine",
  "xguru_multiply_idea",
  "xguru_batch_status",
  "xguru_matrix_status",
  "xguru_diagnose_stall",
  "xguru_repair_diagnose",
  "xguru_health_audit",
  "xguru_runway_status",
  "xguru_crm_list",
  "xguru_daily_ops",
] as const;

export const XGURU_XAPI_TOOL_NAMES = [
  "xguru_x_sync_profile",
  "xguru_x_get_profile",
  "xguru_x_search_moving_trains",
  "xguru_x_get_post_replies",
] as const;

export const XGURU_PLAYBOOK_TOOL_NAMES = [
  "xguru_playbook_index",
  "xguru_playbook_read_chapter",
  "xguru_playbook_search",
] as const;

export { XGURU_UI_TOOL_NAMES, createUiAgentTools };

export const XGURU_AGENT_TOOL_NAMES = [
  ...XGURU_DOMAIN_TOOL_NAMES,
  ...XGURU_XAPI_TOOL_NAMES,
  ...XGURU_PLAYBOOK_TOOL_NAMES,
  ...XGURU_UI_TOOL_NAMES,
] as const;

export type XguruAgentToolName = (typeof XGURU_AGENT_TOOL_NAMES)[number];

export function createStatelessXguruAgentTools(deps: AgentToolDeps): XguruAgentTool[] {
  return [
    ...createDomainAgentTools(deps),
    ...createXApiAgentTools(deps),
    ...createPlaybookAgentTools(deps),
  ];
}

export function createAllXguruAgentTools(
  deps: AgentToolDeps,
  sessionId: string | null = null,
): XguruAgentTool[] {
  return [
    ...createStatelessXguruAgentTools(deps),
    ...createUiAgentTools({ ctx: deps.ctx, sessionId }),
  ];
}

export type { AgentToolDeps, XguruAgentTool } from "./helpers.js";
export {
  parseAgentChartSpec,
  resolveConfinedChartOutPath,
  toVisualAssetSpec,
} from "./chart-spec.js";
