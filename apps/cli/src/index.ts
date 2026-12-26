import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { Command } from "commander";
import { registerCoreCommands } from "./commands/register-core.js";
import { registerStudioAndRadarCommands } from "./commands/register-studio.js";
import { type CliRuntimeOptions, createCliContext } from "./context.js";

export const CLI_NAME = "xguru";

export function formatCliBanner(): string {
  return `${CLI_NAME} (${APP_NAME} v${APP_VERSION})`;
}

export function createCliProgram(runtime: CliRuntimeOptions = {}): Command {
  const ctx = createCliContext(runtime);
  const program = new Command();

  program
    .name(CLI_NAME)
    .description(
      `${APP_NAME} CLI — local-first, human-in-the-loop X writing & audience-growth operating system`,
    )
    .version(APP_VERSION)
    .option("--json", "Output structured JSON")
    .option("--data-dir <path>", "Override XGURU_DATA_DIR for SQLite WAL database");

  registerCoreCommands(program, ctx);
  registerStudioAndRadarCommands(program, ctx);

  return program;
}

export function listRegisteredCliCommands(program: Command = createCliProgram()): string[] {
  const paths: string[] = [];
  const walk = (cmd: Command, prefix: string[]): void => {
    for (const sub of cmd.commands) {
      const next = [...prefix, sub.name()];
      if (sub.commands.length === 0) {
        paths.push(next.join(" "));
      } else {
        walk(sub, next);
      }
    }
  };
  walk(program, []);
  return paths.toSorted();
}

export interface RunCliResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export async function runCli(
  argv: readonly string[],
  runtime: CliRuntimeOptions = {},
): Promise<RunCliResult> {
  let out = "";
  let err = "";
  const appendOut = (chunk: string): void => {
    out += chunk;
    runtime.stdout?.(chunk);
  };
  const appendErr = (chunk: string): void => {
    err += chunk;
    runtime.stderr?.(chunk);
  };
  const program = createCliProgram({ ...runtime, stdout: appendOut, stderr: appendErr });
  program.exitOverride();
  program.configureOutput({ writeOut: appendOut, writeErr: appendErr });

  try {
    await program.parseAsync(["node", CLI_NAME, ...argv]);
    return { exitCode: 0, stdout: out, stderr: err };
  } catch (error) {
    if (error instanceof Error && "exitCode" in error) {
      const rawCode: unknown = Reflect.get(error, "exitCode");
      return { exitCode: typeof rawCode === "number" ? rawCode : 1, stdout: out, stderr: err };
    }
    const message = error instanceof Error ? error.message : String(error);
    appendErr(`Error: ${message}\n`);
    return { exitCode: 1, stdout: out, stderr: err };
  }
}

export type { CliRuntimeOptions } from "./context.js";
