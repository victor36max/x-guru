import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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

const STAGE0_PROFILE = {
  id: "u-stage0",
  username: "stage0_creator",
  name: "Stage 0 Builder",
  description: "Shipping local-first dev tools from scratch.",
  pinned_tweet_id: "tw-s0-1",
  verified: true,
  verified_type: "blue",
  public_metrics: { followers_count: 67, following_count: 137, tweet_count: 12 },
};

const STAGE3_PROFILE = {
  id: "u-stage3",
  username: "stage3_creator",
  name: "Stage 3 Creator",
  description: "Writing daily notes on software economics for 12,000 builders.",
  pinned_tweet_id: "tw-s3-1",
  verified: true,
  verified_type: "blue",
  public_metrics: { followers_count: 12_000, following_count: 280, tweet_count: 420 },
};

const MOCK_TWEETS = [
  {
    id: "tw-s0-1",
    text: "My $12 coffee experiment taught me why 70% of small-account posts stay quiet.",
    created_at: "2026-12-26T09:00:00.000Z",
    public_metrics: {
      impression_count: 240,
      like_count: 14,
      reply_count: 5,
      retweet_count: 1,
      quote_count: 1,
      bookmark_count: 6,
    },
  },
  {
    id: "tw-s0-2",
    text: "Excited to announce our big v2 launch today!",
    created_at: "2026-12-25T12:00:00.000Z",
    public_metrics: {
      impression_count: 80,
      like_count: 2,
      reply_count: 0,
      retweet_count: 0,
      quote_count: 0,
      bookmark_count: 0,
    },
  },
];

async function listenEphemeral(server: net.Server): Promise<number> {
  await new Promise<void>((res, rej) => {
    server.once("error", rej);
    server.listen(0, "127.0.0.1", () => {
      res();
    });
  });
  const addr = server.address();
  if (addr === null || typeof addr === "string") {
    throw new Error("Failed to bind ephemeral port");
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
    if ((await fetch(url)).ok) return;
  } catch {
    // Still booting.
  }
  if (Date.now() >= deadline) throw new Error(`Timed out waiting for ${url}`);
  await new Promise<void>((res) => {
    setTimeout(res, 150);
  });
  await waitForHttpOk(url, deadline);
}

async function startMultiStageMockXApiServer() {
  const server = createServer((req, res) => {
    const reqUrl = req.url ?? "";
    res.setHeader("Content-Type", "application/json");
    if (reqUrl.includes("/2/users/by/username/stage3_creator")) {
      res.statusCode = 200;
      res.end(JSON.stringify({ data: STAGE3_PROFILE }));
      return;
    }
    if (reqUrl.includes("/2/users/by/username/")) {
      res.statusCode = 200;
      res.end(JSON.stringify({ data: STAGE0_PROFILE }));
      return;
    }
    if (reqUrl.includes("/tweets")) {
      res.statusCode = 200;
      res.end(JSON.stringify({ data: MOCK_TWEETS }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "Not found" }));
  });
  return { server, baseUrl: `http://127.0.0.1:${String(await listenEphemeral(server))}/2` };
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
    if (!res.headersSent) res.statusCode = 502;
    res.end();
  });
  req.pipe(upstream);
}

async function stopChild(child: ChildProcess): Promise<void> {
  if (child.killed || child.exitCode !== null) return;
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

export async function startFreshUnsyncedStack(baseWebOrigin: string) {
  const dataDir = mkdtempSync(join(tmpdir(), "xguru-e2e-onboarding-"));
  const mockX = await startMultiStageMockXApiServer();
  const serverPort = await allocatePort();
  const serverUrl = `http://127.0.0.1:${String(serverPort)}`;
  const proxyServer = createServer((req, res) => {
    const path = req.url ?? "/";
    forwardHttp(
      req,
      res,
      path.startsWith("/api/") || path === "/health" ? serverUrl : baseWebOrigin,
    );
  });
  const proxyPort = await listenEphemeral(proxyServer);
  const serverProc = spawn("bun", ["run", "src/index.ts"], {
    cwd: join(resolve(process.cwd()), "apps/server"),
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      XGURU_SERVER_PORT: String(serverPort),
      XGURU_DATA_DIR: dataDir,
      XGURU_X_API_BASE_URL: mockX.baseUrl,
    },
    stdio: "ignore",
  });
  const cleanup = async () => {
    await Promise.all([stopChild(serverProc), closeServer(proxyServer), closeServer(mockX.server)]);
    rmSync(dataDir, { recursive: true, force: true });
  };
  try {
    await waitForHttpOk(`${serverUrl}/health`);
  } catch (error) {
    await cleanup();
    throw error;
  }
  return { webUrl: `http://127.0.0.1:${String(proxyPort)}`, serverUrl, cleanup };
}
