import type { Command } from "commander";
import type { CliContext } from "../context.js";
import { registerIterationChartCommands } from "./iteration-chart.js";
import { registerIterationV2Commands } from "./iteration-v2.js";
import { registerPostCommands } from "./posts.js";
import { registerRadarCommands } from "./radar.js";
import { registerStudioHooksCommands } from "./studio-hooks.js";
import { registerStudioLintCommands } from "./studio-lint.js";
import { registerVaultCommands } from "./vault.js";

export function registerStudioAndRadarCommands(program: Command, ctx: CliContext): void {
  registerVaultCommands(program, ctx);
  registerStudioHooksCommands(program, ctx);
  registerStudioLintCommands(program, ctx);
  registerRadarCommands(program, ctx);
  registerIterationV2Commands(program, ctx);
  registerIterationChartCommands(program, ctx);
  registerPostCommands(program, ctx);
}
