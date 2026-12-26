#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type CliRuntimeOptions, type RunCliResult, runCli } from "./index.js";

export function runCliBin(
  argv: readonly string[] = process.argv.slice(2),
  runtime?: CliRuntimeOptions,
): Promise<RunCliResult> {
  return runCli(argv, {
    stdout: (chunk: string) => {
      process.stdout.write(chunk);
    },
    stderr: (chunk: string) => {
      process.stderr.write(chunk);
    },
    ...runtime,
  });
}

export function isDirectEntrypoint(
  entry: string | undefined = process.argv[1],
  moduleUrl: string = import.meta.url,
): boolean {
  if (entry === undefined || entry === "") {
    return false;
  }
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return moduleUrl === pathToFileURL(entry).href;
  }
}

/* v8 ignore start -- CLI executable entrypoint exercised via bin invocation */
if (isDirectEntrypoint()) {
  const result = await runCliBin(process.argv.slice(2));
  if (result.exitCode !== 0) {
    process.exitCode = result.exitCode;
  }
}
/* v8 ignore stop */
