import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpContext } from "../context.js";
import { registerCockpitTools } from "./cockpit.js";
import { registerDailyOpsTools } from "./daily-ops.js";
import { registerPostAndChartTools } from "./posts.js";
import { registerRadarTools } from "./radar.js";
import { registerLabAndStudioTools } from "./register-lab.js";
import { registerVaultTools } from "./vault.js";

export function registerAllXguruTools(server: McpServer, ctx: McpContext): void {
  registerCockpitTools(server, ctx);
  registerLabAndStudioTools(server, ctx);
  registerVaultTools(server, ctx);
  registerRadarTools(server, ctx);
  registerPostAndChartTools(server, ctx);
  registerDailyOpsTools(server, ctx);
}
