import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const desktopDir = resolve(import.meta.dirname, "..");
const repoRoot = resolve(desktopDir, "../..");
const outDir = join(desktopDir, "out");
const stageDir = join(outDir, "stage");
const resourcesDir = join(outDir, "resources");

/**
 * @param {string} pkgName
 * @param {readonly string[]} searchPaths
 * @returns {string}
 */
function resolvePackageRoot(pkgName, searchPaths) {
  const pkgJsonPath = require.resolve(`${pkgName}/package.json`, { paths: [...searchPaths] });
  return dirname(pkgJsonPath);
}

/**
 * @param {string} filePath
 * @returns {{ readonly version: string; readonly betterSqliteVersion: string }}
 */
function readDesktopManifest(filePath) {
  /** @type {unknown} */
  const parsed = JSON.parse(readFileSync(filePath, "utf8"));
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`Invalid package.json at ${filePath}`);
  }
  const version =
    "version" in parsed && typeof parsed.version === "string" ? parsed.version : "0.0.1";
  const deps =
    "dependencies" in parsed &&
    typeof parsed.dependencies === "object" &&
    parsed.dependencies !== null
      ? parsed.dependencies
      : null;
  const betterSqliteVersion =
    deps !== null && "better-sqlite3" in deps && typeof deps["better-sqlite3"] === "string"
      ? deps["better-sqlite3"]
      : "^13.2.0";
  return { version, betterSqliteVersion };
}

function stageNativeDeps() {
  const betterSqliteRoot = resolvePackageRoot("better-sqlite3", [
    desktopDir,
    join(repoRoot, "packages", "core"),
    repoRoot,
  ]);
  cpSync(betterSqliteRoot, join(stageDir, "node_modules", "better-sqlite3"), {
    recursive: true,
    dereference: true,
  });

  // electron-builder's Bun collector validates better-sqlite3's declared `node-addon-api`
  // production dependency inside `out/stage` before applying the `files` allowlist.
  try {
    const nodeAddonApiRoot = resolvePackageRoot("node-addon-api", [
      betterSqliteRoot,
      desktopDir,
      join(repoRoot, "packages", "core"),
      repoRoot,
    ]);
    cpSync(nodeAddonApiRoot, join(stageDir, "node_modules", "node-addon-api"), {
      recursive: true,
      dereference: true,
    });
  } catch {
    // Optional header-only package; safe to skip if absent.
  }
}

function stageDesktopBundle() {
  const webDistSrc = join(repoRoot, "apps", "web", "dist");
  const migrationsSrc = join(repoRoot, "packages", "core", "src", "db", "migrations");
  const desktopDistSrc = join(desktopDir, "dist");

  for (const requiredDir of [webDistSrc, migrationsSrc, desktopDistSrc]) {
    if (!existsSync(requiredDir)) {
      throw new Error(
        `Missing required build artifact: ${requiredDir}. Run workspace build first.`,
      );
    }
  }

  rmSync(stageDir, { recursive: true, force: true });
  rmSync(resourcesDir, { recursive: true, force: true });
  mkdirSync(join(stageDir, "dist"), { recursive: true });
  mkdirSync(join(stageDir, "node_modules"), { recursive: true });
  mkdirSync(resourcesDir, { recursive: true });

  cpSync(join(desktopDistSrc, "main.js"), join(stageDir, "dist", "main.js"));
  cpSync(join(desktopDistSrc, "preload.cjs"), join(stageDir, "dist", "preload.cjs"));
  stageNativeDeps();
  cpSync(webDistSrc, join(resourcesDir, "web-dist"), { recursive: true, dereference: true });
  cpSync(migrationsSrc, join(resourcesDir, "migrations"), { recursive: true, dereference: true });

  const manifest = readDesktopManifest(join(desktopDir, "package.json"));
  const stagePkg = {
    name: "x-guru",
    productName: "X-Guru",
    version: manifest.version,
    description: "Local-first, agent-native X writing and audience-growth operating system.",
    author: "X-Guru Contributors",
    type: "module",
    main: "dist/main.js",
    dependencies: { "better-sqlite3": manifest.betterSqliteVersion },
  };
  writeFileSync(join(stageDir, "package.json"), `${JSON.stringify(stagePkg, null, 2)}\n`, "utf8");
}

/**
 * @param {boolean} dirOnly
 */
function runElectronBuilder(dirOnly) {
  const builderBin = join(desktopDir, "node_modules", ".bin", "electron-builder");
  const args = ["--config", join(desktopDir, "electron-builder.yml"), "--mac", "--arm64"];
  if (dirOnly) {
    args.push("--dir");
  }
  execFileSync(builderBin, args, {
    cwd: desktopDir,
    stdio: "inherit",
    env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: "false" },
  });
}

stageDesktopBundle();
runElectronBuilder(process.argv.includes("--dir"));
