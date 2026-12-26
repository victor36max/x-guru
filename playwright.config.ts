import { defineConfig, devices } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function firstNonEmpty(...values: ReadonlyArray<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed !== undefined && trimmed !== "") {
      return trimmed;
    }
  }
  return undefined;
}

function allocateDistinctEphemeralPorts(count: number): string[] {
  const script = [
    'import net from "node:net";',
    "const servers = [];",
    "const ports = [];",
    `for (let i = 0; i < ${String(count)}; i += 1) {`,
    "  const server = net.createServer();",
    '  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });',
    "  const addr = server.address();",
    "  ports.push(String(addr.port));",
    "  servers.push(server);",
    "}",
    "await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));",
    'process.stdout.write(ports.join(","));',
  ].join("\n");

  const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
  }).trim();

  const ports = output.split(",").filter((port) => /^\d+$/u.test(port));
  if (ports.length !== count) {
    throw new Error(`Failed to allocate ${String(count)} ephemeral ports (got: "${output}")`);
  }
  return ports;
}

function resolveRuntimeEnv(): {
  readonly serverPort: string;
  readonly webPort: string;
  readonly dataDir: string;
} {
  let serverPort = firstNonEmpty(
    process.env["XGURU_E2E_SERVER_PORT"],
    process.env["XGURU_SERVER_PORT"],
    process.env["PORT"],
  );
  let webPort = firstNonEmpty(process.env["XGURU_E2E_WEB_PORT"], process.env["WEB_PORT"]);

  if (serverPort === undefined || webPort === undefined) {
    const needed = (serverPort === undefined ? 1 : 0) + (webPort === undefined ? 1 : 0);
    const allocated = allocateDistinctEphemeralPorts(needed);
    let cursor = 0;
    if (serverPort === undefined) {
      serverPort = allocated[cursor];
      cursor += 1;
    }
    webPort ??= allocated[cursor];
  }

  if (serverPort === undefined || webPort === undefined) {
    throw new Error("Could not resolve ephemeral ports for Playwright E2E");
  }

  let dataDir = firstNonEmpty(process.env["XGURU_E2E_DATA_DIR"], process.env["XGURU_DATA_DIR"]);
  if (dataDir === undefined) {
    dataDir = mkdtempSync(join(tmpdir(), "xguru-e2e-"));
    process.env["XGURU_E2E_DATA_DIR_OWNED"] = "1";
  }

  process.env["XGURU_E2E_SERVER_PORT"] = serverPort;
  process.env["XGURU_E2E_WEB_PORT"] = webPort;
  process.env["XGURU_E2E_DATA_DIR"] = dataDir;

  return { serverPort, webPort, dataDir };
}

const { serverPort, webPort, dataDir } = resolveRuntimeEnv();
const serverUrl = `http://127.0.0.1:${serverPort}`;
const webUrl = `http://127.0.0.1:${webPort}`;
const isCi = firstNonEmpty(process.env["CI"]) !== undefined;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  globalTeardown: "./e2e/global-teardown.ts",
  use: {
    baseURL: webUrl,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "bun run src/index.ts",
      cwd: "apps/server",
      url: `${serverUrl}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        XGURU_SERVER_PORT: serverPort,
        XGURU_DATA_DIR: dataDir,
      },
    },
    {
      command: "bun run dev -- --host 127.0.0.1 --strictPort",
      cwd: "apps/web",
      url: webUrl,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        WEB_PORT: webPort,
        XGURU_SERVER_PORT: serverPort,
        XGURU_SERVER_URL: serverUrl,
        XGURU_DATA_DIR: dataDir,
      },
    },
  ],
});
