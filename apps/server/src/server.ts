import { serve, type ServerType } from "@hono/node-server";
import { type ServerContextOptions, createServerRuntime } from "./app.js";

export function firstNonEmpty(...values: ReadonlyArray<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed !== undefined && trimmed !== "") {
      return trimmed;
    }
  }
  return undefined;
}

export function parsePort(rawValue: string | undefined, fallback: number): number {
  if (rawValue === undefined) {
    return fallback;
  }
  if (!/^\d+$/u.test(rawValue)) {
    throw new Error(`Invalid server port: ${rawValue}`);
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`Invalid server port: ${rawValue}`);
  }
  return parsed;
}

export interface ServerConfig {
  readonly hostname: string;
  readonly port: number;
  readonly contextOptions?: ServerContextOptions;
}

export function resolveServerConfig(
  env: Record<string, string | undefined> = process.env,
): ServerConfig {
  const hostname = firstNonEmpty(env["HOST"]) ?? "127.0.0.1";
  const rawPort = firstNonEmpty(env["XGURU_SERVER_PORT"], env["PORT"]);
  const port = parsePort(rawPort, 3001);
  const webDistDir = firstNonEmpty(env["XGURU_WEB_DIST_DIR"]);
  const migrationsFolder = firstNonEmpty(env["XGURU_MIGRATIONS_DIR"]);
  if (webDistDir === undefined && migrationsFolder === undefined) {
    return { hostname, port };
  }
  return {
    hostname,
    port,
    contextOptions: {
      ...(webDistDir === undefined ? {} : { webDistDir }),
      ...(migrationsFolder === undefined ? {} : { migrationsFolder }),
    },
  };
}

export interface StartedServer {
  readonly server: ServerType;
  readonly address: string;
  readonly port: number;
  close(): Promise<void>;
}

export function startServer(
  config: ServerConfig = resolveServerConfig(),
  onListening?: (info: { address: string; port: number }) => void,
): Promise<StartedServer> {
  const runtime = createServerRuntime(config.contextOptions);
  return new Promise((resolve) => {
    const server = serve(
      {
        fetch: runtime.app.fetch,
        hostname: config.hostname,
        port: config.port,
      },
      (info) => {
        onListening?.(info);
        resolve({
          server,
          address: info.address,
          port: info.port,
          close: () =>
            new Promise<void>((resolveClose, rejectClose) => {
              runtime.close();
              server.close((error) => {
                if (error !== undefined) {
                  rejectClose(error);
                  return;
                }
                resolveClose();
              });
              if (
                "closeAllConnections" in server &&
                typeof server.closeAllConnections === "function"
              ) {
                server.closeAllConnections();
              }
            }),
        });
      },
    );
  });
}
