#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startHttpMcpServer, startStdioMcpServer } from "./index.js";

export interface ParsedMcpCliArgs {
  readonly mode: "stdio" | "http";
  readonly dataDir: string | undefined;
  readonly host: string;
  readonly port: number;
}

function readArgValue(argv: readonly string[], flag: string): string | undefined {
  const idx = argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= argv.length) {
    return undefined;
  }
  return argv[idx + 1];
}

export function parseMcpCliArgs(
  argv: readonly string[],
  env: Record<string, string | undefined> = process.env,
): ParsedMcpCliArgs {
  const dataDir = readArgValue(argv, "--data-dir");
  const mode = argv.includes("--http") ? "http" : "stdio";
  const host = readArgValue(argv, "--host") ?? "127.0.0.1";
  const portRaw = readArgValue(argv, "--port") ?? env["XGURU_MCP_PORT"] ?? "3031";
  const parsedPort = Number(portRaw);
  const port =
    Number.isInteger(parsedPort) && parsedPort >= 0 && parsedPort <= 65535 ? parsedPort : 3031;
  return { mode, dataDir, host, port };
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

/* v8 ignore start -- MCP executable entrypoint exercised in live transport runs */
function installShutdownHandlers(closeFn: () => Promise<void>): void {
  const shutdown = (): void => {
    void closeFn()
      .catch(() => {
        // Ignore teardown errors during signal shutdown
      })
      .finally(() => {
        process.exit(0);
      });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

if (isDirectEntrypoint()) {
  const parsed = parseMcpCliArgs(process.argv.slice(2));
  if (parsed.mode === "http") {
    const running = await startHttpMcpServer({
      dataDir: parsed.dataDir,
      host: parsed.host,
      port: parsed.port,
    });
    installShutdownHandlers(running.close);
    process.stderr.write(`xguru-mcp listening on ${running.url}\n`);
  } else {
    const running = await startStdioMcpServer({ dataDir: parsed.dataDir });
    installShutdownHandlers(running.close);
  }
}
/* v8 ignore stop */
