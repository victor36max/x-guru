import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import {
  type IncomingMessage,
  type Server,
  type ServerResponse,
  createServer,
  request,
} from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { E2E_STAGED_DRAFT, E2E_UI_TOOL_CALLS } from "./agent-mock-fixtures";

export { E2E_STAGED_DRAFT };

async function listenEphemeral(server: net.Server): Promise<number> {
  await new Promise<void>((res, rej) => {
    server.once("error", rej);
    server.listen(0, "127.0.0.1", () => {
      res();
    });
  });
  const addr = server.address();
  if (addr === null || typeof addr === "string") {
    throw new Error("Server failed to bind ephemeral port");
  }
  return addr.port;
}

async function allocatePort(): Promise<number> {
  const srv = net.createServer();
  const port = await listenEphemeral(srv);
  await new Promise<void>((res) => {
    srv.close(() => {
      res();
    });
  });
  return port;
}

async function waitForHttpOk(url: string, deadline = Date.now() + 15_000): Promise<void> {
  try {
    if ((await fetch(url)).ok) {
      return;
    }
  } catch {
    // Server still starting.
  }
  if (Date.now() >= deadline) {
    throw new Error(`Timed out waiting for ${url}`);
  }
  await new Promise<void>((res) => {
    setTimeout(res, 150);
  });
  await waitForHttpOk(url, deadline);
}

function hasToolResultMessage(rawBody: string): boolean {
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (typeof parsed !== "object" || parsed === null || !("messages" in parsed)) {
      return false;
    }
    const msgs: unknown = Reflect.get(parsed, "messages");
    return (
      Array.isArray(msgs) &&
      msgs.some(
        (m: unknown) => typeof m === "object" && m !== null && Reflect.get(m, "role") === "tool",
      )
    );
  } catch {
    return false;
  }
}

function writeSseChunk(res: ServerResponse, chunk: Record<string, unknown>) {
  res.write(`data: ${JSON.stringify(chunk)}\n\n`);
}

function handleMockCompletionBody(rawBody: string, res: ServerResponse) {
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  const base = {
    id: "chatcmpl-e2e-ui",
    object: "chat.completion.chunk",
    created: 1_766_750_400,
    model: "mock-ui-agent",
  };
  if (hasToolResultMessage(rawBody)) {
    writeSseChunk(res, {
      ...base,
      choices: [
        {
          index: 0,
          delta: {
            role: "assistant",
            content: "Staged your editable draft in Studio and opened the 5-Check Publish Gate.",
          },
          finish_reason: null,
        },
      ],
    });
    writeSseChunk(res, {
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      usage: { prompt_tokens: 20, completion_tokens: 14, total_tokens: 34 },
    });
  } else {
    writeSseChunk(res, {
      ...base,
      choices: [
        {
          index: 0,
          delta: { role: "assistant", tool_calls: E2E_UI_TOOL_CALLS },
          finish_reason: null,
        },
      ],
    });
    writeSseChunk(res, {
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }],
      usage: { prompt_tokens: 12, completion_tokens: 24, total_tokens: 36 },
    });
  }
  res.write("data: [DONE]\n\n");
  res.end();
}

async function startMockOpenAiServer() {
  const server = createServer((req, res) => {
    if (req.method === "POST" && (req.url ?? "").endsWith("/chat/completions")) {
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString("utf8");
      });
      req.on("end", () => {
        handleMockCompletionBody(body, res);
      });
      return;
    }
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Not found" }));
  });
  return { server, baseUrl: `http://127.0.0.1:${String(await listenEphemeral(server))}/v1` };
}

function forwardHttp(req: IncomingMessage, res: ServerResponse, targetOrigin: string) {
  const targetUrl = new URL(req.url ?? "/", targetOrigin);
  const upstream = request(
    targetUrl,
    { method: req.method, headers: { ...req.headers, host: targetUrl.host } },
    (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  upstream.on("error", () => {
    if (!res.headersSent) {
      res.statusCode = 502;
    }
    res.end();
  });
  req.pipe(upstream);
}

async function startProxyServer(webOrigin: string, apiOrigin: string) {
  const server = createServer((req, res) => {
    const path = req.url ?? "/";
    forwardHttp(req, res, path.startsWith("/api/") || path === "/health" ? apiOrigin : webOrigin);
  });
  return { server, url: `http://127.0.0.1:${String(await listenEphemeral(server))}` };
}

async function stopChild(child: ChildProcess): Promise<void> {
  if (child.killed || child.exitCode !== null) {
    return;
  }
  child.kill("SIGTERM");
  await new Promise<void>((res) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      res();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      res();
    });
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((res) => {
    server.close(() => {
      res();
    });
    server.closeAllConnections();
  });
}

function writeMockProviderFiles(dataDir: string, mockBaseUrl: string) {
  const modelsJson = {
    providers: {
      "mock-agent": {
        name: "Mock E2E Agent",
        baseUrl: mockBaseUrl,
        api: "openai-completions",
        apiKey: "mock-e2e-key",
        models: [
          {
            id: "mock-ui-agent",
            name: "Mock UI Agent",
            reasoning: false,
            input: ["text"],
            contextWindow: 128_000,
            maxTokens: 4096,
          },
        ],
      },
    },
  };
  writeFileSync(join(dataDir, "models.json"), JSON.stringify(modelsJson, null, 2), { mode: 0o600 });
  writeFileSync(
    join(dataDir, "ai-settings.json"),
    JSON.stringify(
      { defaults: { providerId: "mock-agent", modelId: "mock-ui-agent", thinkingLevel: "low" } },
      null,
      2,
    ),
    { mode: 0o600 },
  );
}

export interface IsolatedAgentUiStack {
  readonly webUrl: string;
  readonly serverUrl: string;
  readonly cleanup: () => Promise<void>;
}

export async function startIsolatedAgentUiStack(
  baseWebOrigin: string,
): Promise<IsolatedAgentUiStack> {
  const dataDir = mkdtempSync(join(tmpdir(), "xguru-e2e-agent-ui-"));
  const mockLlm = await startMockOpenAiServer();
  writeMockProviderFiles(dataDir, mockLlm.baseUrl);
  const serverPort = await allocatePort();
  const serverUrl = `http://127.0.0.1:${String(serverPort)}`;
  const proxy = await startProxyServer(baseWebOrigin, serverUrl);
  const serverProc = spawn("bun", ["run", "src/index.ts"], {
    cwd: join(resolve(process.cwd()), "apps/server"),
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      XGURU_SERVER_PORT: String(serverPort),
      XGURU_DATA_DIR: dataDir,
    },
    stdio: "ignore",
  });
  const cleanup = async () => {
    await Promise.all([
      stopChild(serverProc),
      closeServer(proxy.server),
      closeServer(mockLlm.server),
    ]);
    rmSync(dataDir, { recursive: true, force: true });
  };
  try {
    await waitForHttpOk(`${serverUrl}/health`);
  } catch (error) {
    await cleanup();
    throw error;
  }
  return { webUrl: proxy.url, serverUrl, cleanup };
}
