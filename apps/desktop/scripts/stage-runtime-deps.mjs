import { cpSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { readJsonObject, readStringDependencies } from "../../../scripts/release-utils.mjs";

export const PI_RUNTIME_PACKAGES = [
  "@earendil-works/pi-ai",
  "@earendil-works/pi-agent-core",
  "@earendil-works/pi-schema",
];

/**
 * All 10 OAuth provider modules lazily imported by `@earendil-works/pi-ai/dist/auth/oauth/load.js`.
 */
export const REQUIRED_PI_OAUTH_MODULES = [
  "anthropic.js",
  "github-copilot.js",
  "google-ai-ultra.js",
  "kimi-coding.js",
  "meta.js",
  "openai-chatgpt.js",
  "openai-codex.js",
  "openrouter.js",
  "radius.js",
  "xai.js",
];

/**
 * Walk upward through `node_modules` directories to locate a package root even when
 * its `exports` map does not expose `./package.json` (e.g. `@earendil-works/pi-ai`).
 *
 * @param {string} pkgName
 * @param {readonly string[]} searchDirs
 * @returns {string}
 */
function findPackageRoot(pkgName, searchDirs) {
  const segments = pkgName.split("/");
  for (const startDir of searchDirs) {
    let current = resolve(startDir);
    while (true) {
      const candidate = join(current, "node_modules", ...segments);
      if (existsSync(join(candidate, "package.json"))) {
        return realpathSync(candidate);
      }
      const parent = dirname(current);
      if (parent === current) {
        break;
      }
      current = parent;
    }
  }
  throw new Error(`Could not locate runtime package "${pkgName}" from: ${searchDirs.join(", ")}`);
}

/**
 * Find the canonical source root of the nearest already-staged copy of `pkgName`
 * visible from `ancestorNodeModules` (innermost first, ending with top-level).
 *
 * @param {string} pkgName
 * @param {readonly string[]} ancestorNodeModules
 * @param {ReadonlyMap<string, string>} stagedAt
 * @returns {string | null}
 */
function resolveNearestStagedRoot(pkgName, ancestorNodeModules, stagedAt) {
  const segments = pkgName.split("/");
  for (const nodeModulesDir of ancestorNodeModules) {
    const existing = stagedAt.get(join(nodeModulesDir, ...segments));
    if (existing !== undefined) {
      return existing;
    }
  }
  return null;
}

/**
 * @param {string} pkgRoot
 * @param {string} dest
 */
function copyPackageWithoutNodeModules(pkgRoot, dest) {
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(pkgRoot, dest, {
    recursive: true,
    dereference: true,
    filter: (src) => !src.slice(pkgRoot.length).includes("node_modules"),
  });
}

/**
 * Determine where to stage `pkgRoot`, hoisting to top-level when no conflicting version
 * exists along `ancestorNodeModules`, or nesting under `parentDest/node_modules/` when
 * a different version is already staged in an ancestor `node_modules` directory.
 *
 * @param {{
 *   readonly name: string;
 *   readonly parentDest: string | null;
 *   readonly ancestorNodeModules: readonly string[];
 *   readonly ancestorPkgRoots: ReadonlySet<string>;
 * }} item
 * @param {string} pkgRoot
 * @param {string} targetNodeModulesDir
 * @param {ReadonlyMap<string, string>} stagedAt
 * @returns {{ readonly dest: string; readonly nextAncestorNodeModules: readonly string[]; readonly isNested: boolean } | null}
 */
function resolveTargetDest(item, pkgRoot, targetNodeModulesDir, stagedAt) {
  const resolvedExisting = resolveNearestStagedRoot(item.name, item.ancestorNodeModules, stagedAt);
  if (resolvedExisting === pkgRoot) {
    return null;
  }
  const segments = item.name.split("/");
  const topDest = join(targetNodeModulesDir, ...segments);
  if (resolvedExisting === null) {
    return {
      dest: topDest,
      nextAncestorNodeModules: [join(topDest, "node_modules"), targetNodeModulesDir],
      isNested: false,
    };
  }
  if (item.parentDest === null || item.ancestorPkgRoots.has(pkgRoot)) {
    return null;
  }
  const nestedDest = join(item.parentDest, "node_modules", ...segments);
  if (stagedAt.get(nestedDest) === pkgRoot) {
    return null;
  }
  return {
    dest: nestedDest,
    nextAncestorNodeModules: [join(nestedDest, "node_modules"), ...item.ancestorNodeModules],
    isNested: true,
  };
}

/**
 * @typedef {{
 *   readonly name: string;
 *   readonly searchDirs: readonly string[];
 *   readonly parentDest: string | null;
 *   readonly ancestorNodeModules: readonly string[];
 *   readonly ancestorPkgRoots: ReadonlySet<string>;
 * }} StageQueueItem
 */

/**
 * @param {StageQueueItem[]} queue
 * @param {string} pkgRoot
 * @param {{ readonly dest: string; readonly nextAncestorNodeModules: readonly string[] }} placement
 * @param {readonly string[]} baseSearchDirs
 * @param {ReadonlySet<string>} ancestorPkgRoots
 */
function enqueuePackageDeps(queue, pkgRoot, placement, baseSearchDirs, ancestorPkgRoots) {
  const pkgManifest = readJsonObject(join(pkgRoot, "package.json"));
  const deps = readStringDependencies(pkgManifest);
  const nextAncestorPkgRoots = new Set([...ancestorPkgRoots, pkgRoot]);
  for (const depName of Object.keys(deps)) {
    queue.push({
      name: depName,
      searchDirs: [pkgRoot, ...baseSearchDirs],
      parentDest: placement.dest,
      ancestorNodeModules: placement.nextAncestorNodeModules,
      ancestorPkgRoots: nextAncestorPkgRoots,
    });
  }
}

/**
 * Recursively stage pure-JS runtime packages and their transitive production dependencies
 * into a target `node_modules` directory (shipped as `Contents/Resources/node_modules` via
 * `extraResources`) so Node's ESM resolver finds externalized packages from `app.asar/dist/main.js`
 * and dynamic `import(new URL(..., import.meta.url))` calls inside `@earendil-works/pi-ai`
 * resolve cleanly on any machine without `electron-builder`'s collector stripping or hanging on them.
 *
 * Conflicting transitive dependency versions are preserved under
 * `<parent>/node_modules/<dep>` (with their own dependencies recursed relative to that
 * nested package) instead of silently downgrading or replacing them.
 *
 * @param {string} targetNodeModulesDir
 * @param {readonly string[]} rootPackages
 * @param {readonly string[]} baseSearchDirs
 */
export function stageRuntimePackageTree(targetNodeModulesDir, rootPackages, baseSearchDirs) {
  /** @type {Map<string, string>} */
  const stagedAt = new Map();
  /** @type {StageQueueItem[]} */
  const queue = rootPackages.map((name) => ({
    name,
    searchDirs: baseSearchDirs,
    parentDest: null,
    ancestorNodeModules: [targetNodeModulesDir],
    ancestorPkgRoots: new Set(),
  }));
  let nestedCount = 0;

  while (queue.length > 0) {
    const item = queue.shift();
    if (item === undefined) {
      continue;
    }
    const pkgRoot = findPackageRoot(item.name, item.searchDirs);
    const placement = resolveTargetDest(item, pkgRoot, targetNodeModulesDir, stagedAt);
    if (placement === null) {
      continue;
    }

    copyPackageWithoutNodeModules(pkgRoot, placement.dest);
    stagedAt.set(placement.dest, pkgRoot);
    if (placement.isNested) {
      nestedCount += 1;
    }
    enqueuePackageDeps(queue, pkgRoot, placement, baseSearchDirs, item.ancestorPkgRoots);
  }

  console.log(
    `Staged ${String(stagedAt.size)} external runtime package(s) (${String(nestedCount)} nested version override(s)) into ${targetNodeModulesDir}.`,
  );
}

/**
 * Verify that all 10 `@earendil-works/pi-ai` lazy OAuth modules exist under a
 * packaged `node_modules` directory.
 *
 * @param {string} nodeModulesDir
 */
export function verifyStagedPiOAuthModules(nodeModulesDir) {
  for (const requiredOAuthFile of REQUIRED_PI_OAUTH_MODULES) {
    const oauthPath = join(
      nodeModulesDir,
      "@earendil-works",
      "pi-ai",
      "dist",
      "auth",
      "oauth",
      requiredOAuthFile,
    );
    if (!existsSync(oauthPath)) {
      throw new Error(`Missing @earendil-works/pi-ai OAuth module: ${oauthPath}`);
    }
  }
}
