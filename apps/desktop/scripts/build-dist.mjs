import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import {
  applyEnvOverrides,
  formatSha256Sums,
  normalizeReleaseVersion,
  readCliFlagValue,
  readJsonObject,
  readStringDependencies,
  resolveMacSigningPlan,
  sha256File,
  writeJson,
} from "../../../scripts/release-utils.mjs";

const require = createRequire(import.meta.url);
const desktopDir = resolve(import.meta.dirname, "..");
const repoRoot = resolve(desktopDir, "../..");
const outDir = join(desktopDir, "out");
const stageDir = join(outDir, "stage");
const resourcesDir = join(outDir, "resources");
const releaseDir = join(outDir, "release");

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
  const parsed = readJsonObject(filePath);
  const version = typeof parsed["version"] === "string" ? parsed["version"] : "0.0.1";
  const deps = readStringDependencies(parsed);
  return {
    version,
    betterSqliteVersion: deps["better-sqlite3"] ?? "^13.2.0",
  };
}

function stageBetterSqliteDeps() {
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

function stageResvgDeps() {
  try {
    const resvgRoot = resolvePackageRoot("@resvg/resvg-js", [
      desktopDir,
      join(repoRoot, "packages", "charts"),
      join(repoRoot, "apps", "server"),
      repoRoot,
    ]);
    cpSync(resvgRoot, join(stageDir, "node_modules", "@resvg", "resvg-js"), {
      recursive: true,
      dereference: true,
    });
    const platformPkg = `@resvg/resvg-js-${process.platform}-${process.arch}`;
    try {
      const resvgPlatformRoot = resolvePackageRoot(platformPkg, [
        resvgRoot,
        join(repoRoot, "packages", "charts"),
        repoRoot,
      ]);
      cpSync(resvgPlatformRoot, join(stageDir, "node_modules", ...platformPkg.split("/")), {
        recursive: true,
        dereference: true,
      });
    } catch {
      // Optional platform package if prebuild is co-located.
    }
  } catch {
    // Skip if @resvg/resvg-js is unavailable.
  }
}

function stageNativeDeps() {
  stageBetterSqliteDeps();
  stageResvgDeps();
}

/**
 * @param {string} releaseVersion
 */
function stageDesktopBundle(releaseVersion) {
  const webDistSrc = join(repoRoot, "apps", "web", "dist");
  const migrationsSrc = join(repoRoot, "packages", "core", "src", "db", "migrations");
  const skillsSrc = join(repoRoot, "skills");
  const desktopDistSrc = join(desktopDir, "dist");

  for (const requiredDir of [webDistSrc, migrationsSrc, skillsSrc, desktopDistSrc]) {
    if (!existsSync(requiredDir)) {
      throw new Error(
        `Missing required build artifact: ${requiredDir}. Run workspace build first.`,
      );
    }
  }

  rmSync(stageDir, { recursive: true, force: true });
  rmSync(resourcesDir, { recursive: true, force: true });
  rmSync(releaseDir, { recursive: true, force: true });
  mkdirSync(join(stageDir, "dist"), { recursive: true });
  mkdirSync(join(stageDir, "node_modules"), { recursive: true });
  mkdirSync(resourcesDir, { recursive: true });

  cpSync(join(desktopDistSrc, "main.js"), join(stageDir, "dist", "main.js"));
  cpSync(join(desktopDistSrc, "preload.cjs"), join(stageDir, "dist", "preload.cjs"));
  stageNativeDeps();
  cpSync(webDistSrc, join(resourcesDir, "web-dist"), { recursive: true, dereference: true });
  cpSync(migrationsSrc, join(resourcesDir, "migrations"), { recursive: true, dereference: true });
  cpSync(skillsSrc, join(resourcesDir, "skills"), { recursive: true, dereference: true });

  const manifest = readDesktopManifest(join(desktopDir, "package.json"));
  writeJson(join(stageDir, "package.json"), {
    name: "x-guru",
    productName: "X-Guru",
    version: releaseVersion,
    description: "Local-first, agent-native X writing and audience-growth operating system.",
    author: "X-Guru Contributors",
    type: "module",
    main: "dist/main.js",
    dependencies: { "better-sqlite3": manifest.betterSqliteVersion },
  });
}

/**
 * @param {string} dir
 * @returns {string[]}
 */
function findNodeBinaries(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  /** @type {string[]} */
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findNodeBinaries(fullPath));
    } else if (entry.isFile() && entry.name.endsWith(".node")) {
      found.push(fullPath);
    }
  }
  return found;
}

function verifyPackagedAppContents() {
  const appResources = join(releaseDir, "mac-arm64", "X-Guru.app", "Contents", "Resources");
  const webIndex = join(appResources, "web-dist", "index.html");
  const migrationsJournal = join(appResources, "migrations", "meta", "_journal.json");
  const unpackedSqlite = join(appResources, "app.asar.unpacked", "node_modules", "better-sqlite3");

  for (const requiredFile of [webIndex, migrationsJournal]) {
    if (!existsSync(requiredFile)) {
      throw new Error(`Packaged X-Guru.app is missing required resource: ${requiredFile}`);
    }
  }

  const nativeBinaries = findNodeBinaries(unpackedSqlite);
  if (nativeBinaries.length === 0) {
    throw new Error(
      `Packaged X-Guru.app is missing unpacked better-sqlite3 .node prebuilds under ${unpackedSqlite}`,
    );
  }
  console.log(
    `Verified packaged X-Guru.app resources (${String(nativeBinaries.length)} unpacked better-sqlite3 .node prebuild(s)).`,
  );
}

/**
 * @param {string} releaseVersion
 */
function writeDesktopChecksums(releaseVersion) {
  const expectedFiles = [
    `X-Guru-${releaseVersion}-arm64.dmg`,
    `X-Guru-${releaseVersion}-arm64.zip`,
  ];
  const entries = expectedFiles.map((filename) => {
    const fullPath = join(releaseDir, filename);
    if (!existsSync(fullPath)) {
      throw new Error(`Expected macOS release artifact not found: ${fullPath}`);
    }
    return { filename, sha256: sha256File(fullPath) };
  });
  const checksumPath = join(releaseDir, "SHA256SUMS.txt");
  writeFileSync(checksumPath, formatSha256Sums(entries), "utf8");
  console.log(`Wrote macOS artifact checksums to ${checksumPath}`);
}

/**
 * @param {boolean} dirOnly
 */
function runElectronBuilder(dirOnly) {
  const signingPlan = resolveMacSigningPlan(process.env);
  console.log(`macOS packaging mode: ${signingPlan.summary}`);

  const builderBin = join(desktopDir, "node_modules", ".bin", "electron-builder");
  const args = [
    "--config",
    join(desktopDir, "electron-builder.yml"),
    "--mac",
    "--arm64",
    ...signingPlan.extraBuilderArgs,
  ];
  if (dirOnly) {
    args.push("--dir");
  }

  execFileSync(builderBin, args, {
    cwd: desktopDir,
    stdio: "inherit",
    env: applyEnvOverrides(process.env, signingPlan.envOverrides),
  });
}

const argv = process.argv.slice(2);
const dirOnly = argv.includes("--dir");
const manifest = readDesktopManifest(join(desktopDir, "package.json"));
const releaseVersion = normalizeReleaseVersion(
  readCliFlagValue(argv, "--version") ?? process.env["XGURU_RELEASE_VERSION"],
  manifest.version,
);

stageDesktopBundle(releaseVersion);
runElectronBuilder(dirOnly);
verifyPackagedAppContents();
if (!dirOnly) {
  writeDesktopChecksums(releaseVersion);
}
