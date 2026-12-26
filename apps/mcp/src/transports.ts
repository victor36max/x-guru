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
    void transport.close();
    void mcpServer.close();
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
