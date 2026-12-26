import { serve } from "@hono/node-server";
import { createApp } from "./app.js";

function firstNonEmpty(...values: ReadonlyArray<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed !== undefined && trimmed !== "") {
      return trimmed;
    }
  }
  return undefined;
}

function parsePort(rawValue: string | undefined, fallback: number): number {
  if (rawValue === undefined) {
    return fallback;
  }
  if (!/^\d+$/.test(rawValue)) {
    throw new Error(`Invalid server port: ${rawValue}`);
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`Invalid server port: ${rawValue}`);
  }
  return parsed;
}

const app = createApp();
const hostname = firstNonEmpty(process.env["HOST"]) ?? "127.0.0.1";
const rawPort = firstNonEmpty(process.env["XGURU_SERVER_PORT"], process.env["PORT"]);
const port = parsePort(rawPort, 3001);

const server = serve(
  {
    fetch: app.fetch,
    hostname,
    port,
  },
  (info) => {
    console.log(`X-Guru server listening on http://${info.address}:${String(info.port)}`);
  },
);

const shutdown = () => {
  server.close();
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
