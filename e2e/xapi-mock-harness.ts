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
import {
  MOCK_POSTS_DATA,
  MOCK_PROFILE_DATA,
  buildMockSearchRecentResponse,
} from "./xapi-mock-fixtures";

async function listenEphemeral(server: Server): Promise<number> {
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
  await new Promise<void>((res, rej) => {
    srv.once("error", rej);
    srv.listen(0, "127.0.0.1", () => {
      res();
    });
  });
  const addr = srv.address();
  await new Promise<void>((res) => {
    srv.close(() => {
      res();
    });
  });
  if (addr === null || typeof addr === "string") {
    throw new Error("Could not allocate ephemeral port");
  }
  return addr.port;
}

async function waitForHttpOk(url: string, deadline = Date.now() + 15_000): Promise<void> {
  try {
    const response = await fetch(url);
    if (response.ok) {
      return;
    }
  } catch {
    // Server still booting; retry after short delay.
  }
  if (Date.now() >= deadline) {
    throw new Error(`Timed out waiting for ${url}`);
  }
  await new Promise<void>((res) => {
    setTimeout(res, 150);
  });
  await waitForHttpOk(url, deadline);
}

function handleMockXApiPost(
  req: IncomingMessage,
  res: ServerResponse,
  nextId: () => string,
  postedBodies: string[],
) {
  let raw = "";
  req.on("data", (chunk: Buffer) => {
    raw += chunk.toString("utf8");
  });
  req.on("end", () => {
    postedBodies.push(raw);
    const id = nextId();
    res.statusCode = 201;
    res.end(JSON.stringify({ data: { id, text: "mock posted tweet" } }));
  });
}

async function startMockXApiServer() {
  const seenPaths: string[] = [];
  const postedBodies: string[] = [];
  let tweetSeq = 0;
  const server = createServer((req, res) => {
    const reqUrl = req.url ?? "";
    seenPaths.push(reqUrl);
    res.setHeader("Content-Type", "application/json");
    if (req.method === "POST" && reqUrl.endsWith("/2/tweets")) {
      handleMockXApiPost(
        req,
        res,
        () => {
          tweetSeq += 1;
          return `tw-e2e-${String(tweetSeq)}`;
        },
        postedBodies,
      );
      return;
    }
    if (reqUrl.includes("/2/users/by/username/")) {
      res.statusCode = 200;
      res.end(JSON.stringify({ data: MOCK_PROFILE_DATA }));
      return;
    }
    if (reqUrl.includes("/2/users/u-901/tweets")) {
      res.statusCode = 200;
      res.end(JSON.stringify({ data: MOCK_POSTS_DATA }));
      return;
    }
    if (reqUrl.includes("/2/tweets/search/recent")) {
      res.statusCode = 200;
      res.end(JSON.stringify(buildMockSearchRecentResponse(reqUrl)));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "Not found" }));
  });
  const port = await listenEphemeral(server);
  return { server, baseUrl: `http://127.0.0.1:${String(port)}/2`, seenPaths, postedBodies };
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
    const target = path.startsWith("/api/") || path === "/health" ? apiOrigin : webOrigin;
    forwardHttp(req, res, target);
  });
  const port = await listenEphemeral(server);
  return { server, url: `http://127.0.0.1:${String(port)}` };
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

export interface IsolatedXApiStack {
  readonly webUrl: string;
  readonly serverUrl: string;
  readonly seenPaths: readonly string[];
  readonly postedBodies: readonly string[];
  readonly cleanup: () => Promise<void>;
}

const MOCK_CREDS = JSON.stringify({
  xapi: {
    bearerToken: "e2e-mock-bearer-token-12345",
    oauthAccessToken: "e2e-mock-oauth-user-token-67890",
  },
});

export async function startIsolatedXApiStack(baseWebOrigin: string): Promise<IsolatedXApiStack> {
  const repoRoot = resolve(process.cwd());
  const dataDir = mkdtempSync(join(tmpdir(), "xguru-e2e-xapi-"));
  writeFileSync(join(dataDir, "credentials.json"), MOCK_CREDS, { mode: 0o600 });

  const mock = await startMockXApiServer();
  const serverPort = await allocatePort();
  const serverUrl = `http://127.0.0.1:${String(serverPort)}`;
  const proxy = await startProxyServer(baseWebOrigin, serverUrl);

  const serverProc = spawn("bun", ["run", "src/index.ts"], {
    cwd: join(repoRoot, "apps/server"),
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      XGURU_SERVER_PORT: String(serverPort),
      XGURU_DATA_DIR: dataDir,
      XGURU_X_API_BASE_URL: mock.baseUrl,
    },
    stdio: "ignore",
  });

  const cleanup = async () => {
    await Promise.all([stopChild(serverProc), closeServer(proxy.server), closeServer(mock.server)]);
    rmSync(dataDir, { recursive: true, force: true });
  };

  try {
    await waitForHttpOk(`${serverUrl}/health`);
  } catch (error) {
    await cleanup();
    throw error;
  }

  return {
    webUrl: proxy.url,
    serverUrl,
    seenPaths: mock.seenPaths,
    postedBodies: mock.postedBodies,
    cleanup,
  };
}
