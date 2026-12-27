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

const argv = process.argv.slice(2);
const appFlagIndex = argv.indexOf("--app");
const explicitAppPath =
  appFlagIndex >= 0 && typeof argv[appFlagIndex + 1] === "string"
    ? resolve(argv[appFlagIndex + 1])
    : null;

/**
 * @param {string} appPath
 * @param {string} tempDataDir
 * @param {string} reportPath
 * @returns {{ executable: string; args: string[]; env: NodeJS.ProcessEnv }}
 */
function resolvePackagedTarget(appPath, tempDataDir, reportPath) {
  let targetAppPath = appPath;
  if (appPath.endsWith(".app")) {
    // Isolate the .app bundle outside the workspace tree so Node cannot accidentally
    // resolve missing dependencies from parent repo node_modules directories.
    const isolatedAppPath = join(tempDataDir, "isolated-X-Guru.app");
    execFileSync("ditto", [appPath, isolatedAppPath], { stdio: "inherit" });
    targetAppPath = isolatedAppPath;
  }
  const appBinary = targetAppPath.endsWith(".app")
    ? join(targetAppPath, "Contents", "MacOS", "X-Guru")
    : targetAppPath;
  if (!existsSync(appBinary)) {
    throw new Error(`Packaged macOS app binary not found: ${appBinary}`);
  }
  return {
    executable: appBinary,
    args: [],
    env: {
      ...process.env,
      XGURU_DATA_DIR: tempDataDir,
      XGURU_DESKTOP_SMOKE: "1",
      XGURU_DESKTOP_SMOKE_REPORT: reportPath,
    },
  };
}

/**
 * Resolve either the packaged `X-Guru.app` binary (when `--app` is passed)
 * or the dev Electron binary + `dist/main.js`.
 *
 * @param {string} tempDataDir
 * @param {string} reportPath
 * @returns {{ executable: string; args: string[]; env: NodeJS.ProcessEnv }}
 */
function resolveLaunchTarget(tempDataDir, reportPath) {
  if (explicitAppPath !== null) {
    return resolvePackagedTarget(explicitAppPath, tempDataDir, reportPath);
  }

  const mainEntry = join(desktopDir, "dist", "main.js");
  const webDist = join(repoRoot, "apps", "web", "dist");
  const skillsDir = join(repoRoot, "skills");
  if (!existsSync(mainEntry) || !existsSync(webDist) || !existsSync(skillsDir)) {
    throw new Error("Build @x-guru/desktop and @x-guru/web before running smoke test.");
  }

  /** @type {unknown} */
  const resolvedElectron = require("electron");
  if (typeof resolvedElectron !== "string") {
    throw new TypeError("Could not resolve Electron binary path.");
  }

  return {
    executable: resolvedElectron,
    args: [mainEntry],
    env: {
      ...process.env,
      XGURU_DATA_DIR: tempDataDir,
      XGURU_WEB_DIST_DIR: webDist,
      XGURU_SKILLS_DIR: skillsDir,
      XGURU_DESKTOP_SMOKE: "1",
      XGURU_DESKTOP_SMOKE_REPORT: reportPath,
    },
  };
}

/**
 * @param {unknown} report
 * @returns {boolean}
 */
function isValidSmokeReport(report) {
  if (typeof report !== "object" || report === null) {
    return false;
  }
  const hasOk = "ok" in report && report.ok === true;
  const hasProviders =
    "aiProvidersStatus" in report &&
    report.aiProvidersStatus === 200 &&
    "aiProvidersCount" in report &&
    typeof report.aiProvidersCount === "number" &&
    report.aiProvidersCount > 0;
  const hasSkills =
    "agentSkillsStatus" in report &&
    report.agentSkillsStatus === 200 &&
    "agentSkillsCount" in report &&
    typeof report.agentSkillsCount === "number" &&
    report.agentSkillsCount >= 10;
  const hasOAuthLazyLoad = "oauthLazyLoadOk" in report && report.oauthLazyLoadOk === true;
  return hasOk && hasProviders && hasSkills && hasOAuthLazyLoad;
}

const tempDataDir = mkdtempSync(join(tmpdir(), "xguru-electron-smoke-"));
const reportPath = join(tempDataDir, "smoke-report.json");

try {
  const target = resolveLaunchTarget(tempDataDir, reportPath);
  execFileSync(target.executable, target.args, {
    cwd: desktopDir,
    stdio: "inherit",
    timeout: 60_000,
    env: target.env,
  });

  if (!existsSync(reportPath)) {
    throw new Error("Electron smoke test exited without writing smoke-report.json.");
  }
  /** @type {unknown} */
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  console.log(JSON.stringify(report, null, 2));
  if (!isValidSmokeReport(report)) {
    process.exit(1);
  }
} finally {
  rmSync(tempDataDir, { recursive: true, force: true });
}
