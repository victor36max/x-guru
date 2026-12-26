import { type IncomingMessage, type Server, type ServerResponse, createServer } from "node:http";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { APP_NAME, APP_VERSION } from "@x-guru/core";
import type { McpRuntimeOptions } from "./context.js";

export interface HttpMcpServerOptions extends McpRuntimeOptions {
  readonly port?: number;
  readonly host?: string;
}

export interface RunningHttpMcpServer {
  readonly server: Server;
  readonly host: string;
  readonly port: number;
  readonly url: string;
  readonly close: () => Promise<void>;
}

export async function startStdioMcpServer(
  createServerFn: (options?: McpRuntimeOptions) => McpServer,
  options: McpRuntimeOptions = {},
): Promise<{ readonly mcpServer: McpServer; readonly close: () => Promise<void> }> {
  const mcpServer = createServerFn(options);
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);
  return {
    mcpServer,
    close: async () => {
      await mcpServer.close();
    },
  };
}

const ALLOWED_LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function parseAllowedHostHeader(hostHeader: string | undefined): URL | null {
  if (hostHeader === undefined) {
    return null;
  }
  const trimmed = hostHeader.trim();
  if (trimmed.length === 0 || /[\s@/\\]/u.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(`http://${trimmed}`);
    if (!ALLOWED_LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function validateMcpHostAndOrigin(req: IncomingMessage): string | null {
  const parsedHost = parseAllowedHostHeader(req.headers.host);
  if (parsedHost === null) {
    return "Forbidden: Host header must target localhost or loopback.";
  }
  const originHeader = req.headers.origin;
  if (originHeader === undefined) {
    return null;
  }
  try {
    const parsedOrigin = new URL(originHeader);
    const sameOrigin =
      parsedOrigin.protocol === "http:" &&
      ALLOWED_LOOPBACK_HOSTS.has(parsedOrigin.hostname.toLowerCase()) &&
      parsedOrigin.host.toLowerCase() === parsedHost.host.toLowerCase();
    if (!sameOrigin) {
      return "Forbidden: cross-origin Origin header rejected on /mcp.";
    }
    return null;
  } catch {
    return "Forbidden: invalid Origin header on /mcp.";
  }
}

function handleForbiddenRequest(res: ServerResponse, message: string): void {
  res.writeHead(403, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: message }));
}

function handleHealthRequest(res: ServerResponse): void {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true, name: "xguru-mcp", app: APP_NAME, version: APP_VERSION }));
}

function handleNotFoundRequest(res: ServerResponse): void {
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "Not found. Use POST /mcp or GET /health." }));
}

async function handleStatelessMcpRequest(
  createServerFn: (options?: McpRuntimeOptions) => McpServer,
  options: McpRuntimeOptions,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const mcpServer = createServerFn(options);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    void transport.close().catch(() => {
      // Ignore transport close error after response ends
    });
    void mcpServer.close().catch(() => {
      // Ignore server close error after response ends
    });
  });
  await mcpServer.connect(transport);
  await transport.handleRequest(req, res);
}

function createMcpRequestListener(
  createServerFn: (options?: McpRuntimeOptions) => McpServer,
  options: McpRuntimeOptions,
) {
  return (req: IncomingMessage, res: ServerResponse): void => {
    const pathname = (req.url ?? "/").split("?")[0] ?? "/";
    if (pathname === "/health" && req.method === "GET") {
      handleHealthRequest(res);
      return;
    }
    if (pathname === "/mcp") {
      const securityError = validateMcpHostAndOrigin(req);
      if (securityError !== null) {
        handleForbiddenRequest(res, securityError);
        return;
      }
      void handleStatelessMcpRequest(createServerFn, options, req, res).catch((error: unknown) => {
        if (!res.headersSent) {
          const message = error instanceof Error ? error.message : String(error);
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: message }));
        }
      });
      return;
    }
    handleNotFoundRequest(res);
  };
}

function listenServer(httpServer: Server, port: number, host: string): Promise<number> {
  return new Promise<number>((resolveListen, rejectListen) => {
    httpServer.once("error", rejectListen);
    httpServer.listen(port, host, () => {
      httpServer.off("error", rejectListen);
      const addr = httpServer.address();
      resolveListen(typeof addr === "object" && addr !== null ? addr.port : port);
    });
  });
}

function closeServer(httpServer: Server): Promise<void> {
  return new Promise<void>((resolveClose, rejectClose) => {
    httpServer.close((err) => {
      if (err !== undefined && err !== null) {
        rejectClose(err);
        return;
      }
      resolveClose();
    });
  });
}

export async function startHttpMcpServer(
  createServerFn: (options?: McpRuntimeOptions) => McpServer,
  options: HttpMcpServerOptions = {},
): Promise<RunningHttpMcpServer> {
  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 0;
  const httpServer = createServer(createMcpRequestListener(createServerFn, options));
  const actualPort = await listenServer(httpServer, requestedPort, host);

  return {
    server: httpServer,
    host,
    port: actualPort,
    url: `http://${host}:${String(actualPort)}/mcp`,
    close: () => closeServer(httpServer),
  };
}
