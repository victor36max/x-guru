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
import {
  PI_RUNTIME_PACKAGES,
  stageRuntimePackageTree,
  verifyStagedPiOAuthModules,
} from "./stage-runtime-deps.mjs";

const require = createRequire(import.meta.url);
const desktopDir = resolve(import.meta.dirname, "..");
const repoRoot = resolve(desktopDir, "../..");
const outDir = join(desktopDir, "out");
const stageDir = join(outDir, "stage");
const resourcesDir = join(outDir, "resources");
const releaseDir = join(outDir, "release");

/** @param {string} pkgName @param {readonly string[]} searchPaths @returns {string} */
function resolvePackageRoot(pkgName, searchPaths) {
  return dirname(require.resolve(`${pkgName}/package.json`, { paths: [...searchPaths] }));
}

/** @param {string} filePath */
function readDesktopManifest(filePath) {
  const parsed = readJsonObject(filePath);
  const deps = readStringDependencies(parsed);
  return {
    version: typeof parsed["version"] === "string" ? parsed["version"] : "0.0.1",
    betterSqliteVersion: deps["better-sqlite3"] ?? "^13.2.0",
    resvgVersion: deps["@resvg/resvg-js"] ?? "^2.6.2",
  };
}

/** @param {string} pkgName @param {readonly string[]} searchPaths @param {string} dest */
function copyResolvedPkg(pkgName, searchPaths, dest) {
  const root = resolvePackageRoot(pkgName, searchPaths);
  cpSync(root, dest, { recursive: true, dereference: true });
  return root;
}

function stageNativeDeps() {
  const coreDir = join(repoRoot, "packages", "core");
  const chartsDir = join(repoRoot, "packages", "charts");
  const sqliteRoot = copyResolvedPkg(
    "better-sqlite3",
    [desktopDir, coreDir, repoRoot],
    join(stageDir, "node_modules", "better-sqlite3"),
  );
  // electron-builder's Bun collector validates better-sqlite3's node-addon-api dep.
  try {
    copyResolvedPkg(
      "node-addon-api",
      [sqliteRoot, desktopDir, coreDir, repoRoot],
      join(stageDir, "node_modules", "node-addon-api"),
    );
  } catch {
    // Optional header-only package.
  }
  try {
    const resvgRoot = copyResolvedPkg(
      "@resvg/resvg-js",
      [desktopDir, chartsDir, join(repoRoot, "apps", "server"), repoRoot],
      join(stageDir, "node_modules", "@resvg", "resvg-js"),
    );
    const platformPkg = `@resvg/resvg-js-${process.platform}-${process.arch}`;
    try {
      copyResolvedPkg(
        platformPkg,
        [resvgRoot, chartsDir, repoRoot],
        join(stageDir, "node_modules", ...platformPkg.split("/")),
      );
    } catch {
      // Optional platform package if prebuild is co-located.
    }
  } catch {
    // Skip if @resvg/resvg-js is unavailable.
  }
}

/**
 * Copy runtime main/preload entrypoints and all sibling tsup ESM/CJS chunks
 * into the staged app bundle (excluding library entrypoint `index.js`, sourcemaps, and `.d.ts`).
 *
 * @param {string} srcDir
 * @param {string} destDir
 */
function stageDesktopDist(srcDir, destDir) {
  let copiedCount = 0;
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isFile()) {
      continue;
    }
    const { name } = entry;
    if (name === "index.js" || name.endsWith(".map") || name.endsWith(".d.ts")) {
      continue;
    }
    if (!name.endsWith(".js") && !name.endsWith(".cjs")) {
      continue;
    }
    cpSync(join(srcDir, name), join(destDir, name));
    copiedCount += 1;
  }
  for (const requiredEntry of ["main.js", "preload.cjs"]) {
    if (!existsSync(join(destDir, requiredEntry))) {
      throw new Error(`Missing required staged desktop entry: ${join(destDir, requiredEntry)}`);
    }
  }
  console.log(`Staged ${String(copiedCount)} desktop runtime bundle file(s) into ${destDir}.`);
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

  stageDesktopDist(desktopDistSrc, join(stageDir, "dist"));
  stageNativeDeps();
  const piNodeModulesDir = join(resourcesDir, "pi-node-modules");
  stageRuntimePackageTree(piNodeModulesDir, PI_RUNTIME_PACKAGES, [
    desktopDir,
    join(repoRoot, "apps", "server"),
    repoRoot,
  ]);
  verifyStagedPiOAuthModules(piNodeModulesDir);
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
    dependencies: {
      "@resvg/resvg-js": manifest.resvgVersion,
      "better-sqlite3": manifest.betterSqliteVersion,
    },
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
  const skillsDir = join(appResources, "skills");
  const unpackedSqlite = join(appResources, "app.asar.unpacked", "node_modules", "better-sqlite3");
  const unpackedResvg = join(appResources, "app.asar.unpacked", "node_modules", "@resvg");

  for (const requiredFile of [webIndex, migrationsJournal, skillsDir]) {
    if (!existsSync(requiredFile)) {
      throw new Error(`Packaged X-Guru.app is missing required resource: ${requiredFile}`);
    }
  }
  verifyStagedPiOAuthModules(join(appResources, "node_modules"));

  const skillDirs = readdirSync(skillsDir, { withFileTypes: true }).filter(
    (entry) =>
      entry.isDirectory() &&
      entry.name.startsWith("xguru-") &&
      existsSync(join(skillsDir, entry.name, "SKILL.md")),
  );
  if (skillDirs.length < 10) {
    throw new Error(
      `Packaged X-Guru.app is missing Robot skills under ${skillsDir} (found ${String(skillDirs.length)}, expected at least 10).`,
    );
  }

  const nativeBinaries = findNodeBinaries(unpackedSqlite);
  if (nativeBinaries.length === 0) {
    throw new Error(
      `Packaged X-Guru.app is missing unpacked better-sqlite3 .node prebuilds under ${unpackedSqlite}`,
    );
  }
  const resvgBinaries = findNodeBinaries(unpackedResvg);
  if (resvgBinaries.length === 0) {
    throw new Error(
      `Packaged X-Guru.app is missing unpacked @resvg/resvg-js .node prebuilds under ${unpackedResvg}`,
    );
  }
  console.log(
    `Verified packaged X-Guru.app resources (${String(skillDirs.length)} Robot skills, ${String(nativeBinaries.length)} better-sqlite3 + ${String(resvgBinaries.length)} @resvg .node prebuild(s)).`,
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
