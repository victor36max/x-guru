import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { type McpRuntimeOptions, createMcpContext } from "./context.js";
import { XGURU_MCP_PROMPT_NAMES, registerXguruPrompts } from "./prompts.js";
import { registerAllXguruTools } from "./tools/index.js";
import {
  type HttpMcpServerOptions,
  type RunningHttpMcpServer,
  startHttpMcpServer as startHttpTransport,
  startStdioMcpServer as startStdioTransport,
} from "./transports.js";

export const MCP_SERVER_NAME = "xguru-mcp";

export const XGURU_MCP_TOOL_NAMES = [
  "xguru_status",
  "xguru_today",
  "xguru_audit_sf",
  "xguru_profile_audit",
  "xguru_batch_status",
  "xguru_matrix_status",
  "xguru_diagnose_stall",
  "xguru_repair_diagnose",
  "xguru_health_audit",
  "xguru_runway_status",
  "xguru_crm_list",
  "xguru_sync_preview",
  "xguru_interview",
  "xguru_stories",
  "xguru_topics_set",
  "xguru_intro",
  "xguru_starters",
  "xguru_hooks_lab",
  "xguru_lint_post",
  "xguru_polish_human",
  "xguru_v2_mine",
  "xguru_multiply_idea",
  "xguru_quote_coach",
  "xguru_reply_tools",
  "xguru_post_workflow",
  "xguru_chart_render",
  "xguru_daily_ops",
] as const;

export function getMcpServerMetadata(): { name: string; app: string; version: string } {
  return { name: MCP_SERVER_NAME, app: APP_NAME, version: APP_VERSION };
}

export function createXguruMcpServer(options: McpRuntimeOptions = {}): McpServer {
  const ctx = createMcpContext(options);
  const server = new McpServer({ name: MCP_SERVER_NAME, version: APP_VERSION });

  registerAllXguruTools(server, ctx);
  registerXguruPrompts(server, ctx);

  return server;
}

export function startStdioMcpServer(
  options: McpRuntimeOptions = {},
): Promise<{ readonly mcpServer: McpServer; readonly close: () => Promise<void> }> {
  return startStdioTransport(createXguruMcpServer, options);
}

export function startHttpMcpServer(
  options: HttpMcpServerOptions = {},
): Promise<RunningHttpMcpServer> {
  return startHttpTransport(createXguruMcpServer, options);
}

export { XGURU_MCP_PROMPT_NAMES };
export type { HttpMcpServerOptions, McpRuntimeOptions, RunningHttpMcpServer };
