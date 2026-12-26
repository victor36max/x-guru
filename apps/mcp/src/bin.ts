#!/usr/bin/env node
import { pathToFileURL } from "node:url";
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

function isDirectEntrypoint(): boolean {
  const entry = process.argv[1];
  if (entry === undefined || entry === "") {
    return false;
  }
  return import.meta.url === pathToFileURL(entry).href;
}

/* v8 ignore start -- MCP executable entrypoint exercised in live transport runs */
if (isDirectEntrypoint()) {
  const parsed = parseMcpCliArgs(process.argv.slice(2));
  if (parsed.mode === "http") {
    const running = await startHttpMcpServer({
      dataDir: parsed.dataDir,
      host: parsed.host,
      port: parsed.port,
    });
    process.stderr.write(`xguru-mcp listening on ${running.url}\n`);
  } else {
    await startStdioMcpServer({ dataDir: parsed.dataDir });
  }
}
/* v8 ignore stop */
