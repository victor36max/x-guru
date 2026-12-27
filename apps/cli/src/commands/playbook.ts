import { getPlaybookStatus, importPlaybookChapters } from "@x-guru/core/playbook";
import type { Command } from "commander";
import type { CliContext } from "../context.js";

function registerPlaybookStatusCommand(playbook: Command, ctx: CliContext): void {
  playbook
    .command("status")
    .description("Show installed local full chapters vs OSS structured reference chapters")
    .action((_opts: Record<string, unknown>, cmd: Command) => {
      const status = getPlaybookStatus({ env: ctx.getEnv(cmd) });
      ctx.emit(
        cmd,
        status,
        [
          `Playbook chapters dir: ${status.chaptersDir}`,
          `Installed local full:  ${String(status.localFullCount)} / ${String(status.totalChapters)}`,
          `OSS reference fallback: ${String(status.ossReferenceCount)}`,
          status.installedChapters.length > 0
            ? `Installed: ${status.installedChapters.join(", ")}`
            : "Installed: none (using OSS structured reference for all 27 chapters)",
        ].join("\n"),
      );
    });
}

function registerPlaybookImportCommand(playbook: Command, ctx: CliContext): void {
  playbook
    .command("import <source>")
    .description(
      "Import local playbook chapter markdown file or directory into <XGURU_DATA_DIR>/playbook/chapters/",
    )
    .option("--chapter <nn>", "Explicit chapter number (00..26) when importing a single file")
    .action((source: string, opts: { chapter?: string }, cmd: Command) => {
      const result = importPlaybookChapters(source, {
        env: ctx.getEnv(cmd),
        chapter: opts.chapter,
      });
      const lines = [
        `Imported ${String(result.imported.length)} chapter(s) into ${result.chaptersDir}.`,
        ...result.imported.map(
          (item) => `  - ch ${item.chapter}: ${item.destinationPath} (${String(item.bytes)} bytes)`,
        ),
      ];
      if (result.skipped.length > 0) {
        lines.push(`Skipped ${String(result.skipped.length)} file(s):`);
        for (const item of result.skipped) {
          lines.push(`  - ${item.sourceFile}: ${item.reason}`);
        }
      }
      lines.push(
        `Playbook coverage: ${String(result.status.localFullCount)}/${String(result.status.totalChapters)} local full.`,
      );
      ctx.emit(cmd, result, lines.join("\n"));
    });
}

export function registerPlaybookCommands(program: Command, ctx: CliContext): void {
  const playbook = program
    .command("playbook")
    .description("Inspect and import local Playbook Chapter markdown overlays (00..26)");

  registerPlaybookStatusCommand(playbook, ctx);
  registerPlaybookImportCommand(playbook, ctx);
}
