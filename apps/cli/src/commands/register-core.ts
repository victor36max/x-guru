import type { Command } from "commander";
import type { CliContext } from "../context.js";
import { registerAuditHealthCommands } from "./audit-health.js";
import { registerAuditProfileCommands } from "./audit-profile.js";
import { registerDailyCommands } from "./daily.js";
import { registerLabBatchCommands } from "./lab-batch.js";
import { registerLabRepairCommands } from "./lab-repair.js";
import { registerPlaybookCommands } from "./playbook.js";
import { registerStatusCommands } from "./status.js";

export function registerCoreCommands(program: Command, ctx: CliContext): void {
  registerStatusCommands(program, ctx);
  registerDailyCommands(program, ctx);
  registerAuditProfileCommands(program, ctx);
  registerAuditHealthCommands(program, ctx);
  registerLabBatchCommands(program, ctx);
  registerLabRepairCommands(program, ctx);
  registerPlaybookCommands(program, ctx);
}
