import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const desktopDir = resolve(import.meta.dirname, "..");
const repoRoot = resolve(desktopDir, "../..");

if (process.platform !== "darwin") {
  console.log(
    JSON.stringify({
      skipped: true,
      reason: `Native macOS Electron smoke test skipped on platform "${process.platform}".`,
    }),
  );
  process.exit(0);
}

const mainEntry = join(desktopDir, "dist", "main.js");
const webDist = join(repoRoot, "apps", "web", "dist");
if (!existsSync(mainEntry) || !existsSync(webDist)) {
  throw new Error("Build @x-guru/desktop and @x-guru/web before running smoke test.");
}

/** @type {unknown} */
const resolvedElectron = require("electron");
if (typeof resolvedElectron !== "string") {
  throw new TypeError("Could not resolve Electron binary path.");
}

const tempDataDir = mkdtempSync(join(tmpdir(), "xguru-electron-smoke-"));
const reportPath = join(tempDataDir, "smoke-report.json");

try {
  execFileSync(resolvedElectron, [mainEntry], {
    cwd: desktopDir,
    stdio: "inherit",
    timeout: 60_000,
    env: {
      ...process.env,
      XGURU_DATA_DIR: tempDataDir,
      XGURU_WEB_DIST_DIR: webDist,
      XGURU_DESKTOP_SMOKE: "1",
      XGURU_DESKTOP_SMOKE_REPORT: reportPath,
    },
  });

  if (!existsSync(reportPath)) {
    throw new Error("Electron smoke test exited without writing smoke-report.json.");
  }
  /** @type {unknown} */
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  console.log(JSON.stringify(report, null, 2));
  const ok = typeof report === "object" && report !== null && "ok" in report && report.ok === true;
  if (!ok) {
    process.exit(1);
  }
} finally {
  rmSync(tempDataDir, { recursive: true, force: true });
}
