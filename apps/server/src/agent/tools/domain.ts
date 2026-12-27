import { createCockpitTools } from "./cockpit.js";
import { createDailyOpsTools } from "./daily-ops.js";
import type { AgentToolDeps, XguruAgentTool } from "./helpers.js";
import { createIterationTools } from "./iteration.js";
import { createLabBatchTools } from "./lab-batch.js";
import { createLabHealthTools } from "./lab-health.js";
import { createPostAndChartTools } from "./posts.js";
import { createRadarTools } from "./radar.js";
import { createStudioTools } from "./studio.js";
import { createVaultTools } from "./vault.js";

export function createDomainAgentTools(deps: AgentToolDeps): XguruAgentTool[] {
  return [
    ...createCockpitTools(deps),
    ...createVaultTools(deps),
    ...createStudioTools(deps),
    ...createPostAndChartTools(deps),
    ...createRadarTools(deps),
    ...createIterationTools(deps),
    ...createLabBatchTools(deps),
    ...createLabHealthTools(deps),
    ...createDailyOpsTools(deps),
  ];
}
