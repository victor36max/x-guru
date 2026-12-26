import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpContext } from "../context.js";
import { registerIterationTools } from "./iteration.js";
import { registerLabBatchTools } from "./lab-batch.js";
import { registerLabHealthTools } from "./lab-health.js";
import { registerStudioTools } from "./studio.js";

export function registerLabAndStudioTools(server: McpServer, ctx: McpContext): void {
  registerLabBatchTools(server, ctx);
  registerLabHealthTools(server, ctx);
  registerStudioTools(server, ctx);
  registerIterationTools(server, ctx);
}
