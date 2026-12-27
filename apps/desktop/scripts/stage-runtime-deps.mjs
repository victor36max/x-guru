import { cpSync, existsSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { readJsonObject, readStringDependencies } from "../../../scripts/release-utils.mjs";

export const PI_RUNTIME_PACKAGES = [
  "@earendil-works/pi-ai",
  "@earendil-works/pi-agent-core",
  "@earendil-works/pi-schema",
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
 * Recursively stage pure-JS runtime packages and their transitive production dependencies
 * into a target `node_modules` directory (shipped as `Contents/Resources/node_modules` via
 * `extraResources`) so Node's ESM resolver finds externalized packages from `app.asar/dist/main.js`
 * and dynamic `import(new URL(..., import.meta.url))` calls inside `@earendil-works/pi-ai`
 * resolve cleanly on any machine without `electron-builder`'s collector stripping or hanging on them.
 *
 * @param {string} targetNodeModulesDir
 * @param {readonly string[]} rootPackages
 * @param {readonly string[]} baseSearchDirs
 */
export function stageRuntimePackageTree(targetNodeModulesDir, rootPackages, baseSearchDirs) {
  /** @type {Set<string>} */
  const staged = new Set();
  /** @type {Array<{ name: string; searchDirs: readonly string[] }>} */
  const queue = rootPackages.map((name) => ({ name, searchDirs: baseSearchDirs }));

  while (queue.length > 0) {
    const item = queue.shift();
    if (item === undefined || staged.has(item.name)) {
      continue;
    }
    const pkgRoot = findPackageRoot(item.name, item.searchDirs);
    staged.add(item.name);
    const dest = join(targetNodeModulesDir, ...item.name.split("/"));
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(pkgRoot, dest, {
      recursive: true,
      dereference: true,
      filter: (src) => !src.slice(pkgRoot.length).includes("node_modules"),
    });

    const pkgManifest = readJsonObject(join(pkgRoot, "package.json"));
    const deps = readStringDependencies(pkgManifest);
    for (const depName of Object.keys(deps)) {
      if (!staged.has(depName)) {
        queue.push({ name: depName, searchDirs: [pkgRoot, ...baseSearchDirs] });
      }
    }
  }

  verifyStagedPiOAuthModules(targetNodeModulesDir);
  console.log(
    `Staged ${String(staged.size)} external Pi runtime package(s) into ${targetNodeModulesDir}.`,
  );
}

/**
 * Verify that the required `@earendil-works/pi-ai` lazy OAuth modules exist under a
 * packaged `node_modules` directory.
 *
 * @param {string} nodeModulesDir
 */
export function verifyStagedPiOAuthModules(nodeModulesDir) {
  for (const requiredOAuthFile of ["openai-codex.js", "anthropic.js", "xai.js"]) {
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
