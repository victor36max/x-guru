import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import {
  formatSha256Sums,
  normalizeReleaseVersion,
  readCliFlagValue,
  readJsonObject,
  readStringDependencies,
  sha256File,
  sortByKey,
  writeJson,
} from "./release-utils.mjs";

const repoRoot = resolve(import.meta.dirname, "..");

const WEB_SERVER_START_SCRIPT = `#!/usr/bin/env node
import { join } from "node:path";
import { resolveServerConfig, startServer } from "@x-guru/server/server";

const bundleRoot = import.meta.dirname;
const env = {
  ...process.env,
  XGURU_WEB_DIST_DIR: process.env["XGURU_WEB_DIST_DIR"] || join(bundleRoot, "web-dist"),
  XGURU_MIGRATIONS_DIR:
    process.env["XGURU_MIGRATIONS_DIR"] || join(bundleRoot, "packages", "core", "dist", "db", "migrations"),
};
const started = await startServer(resolveServerConfig(env), (info) => {
  console.log(\`X-Guru web+server listening on http://\${info.address}:\${String(info.port)}\`);
});
const shutdown = () => {
  void started
    .close()
    .catch(() => {})
    .finally(() => process.exit(0));
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
`;

const CLI_BIN_SCRIPT = `#!/usr/bin/env node
import { runCliBin } from "../cli/dist/bin.js";

const result = await runCliBin(process.argv.slice(2));
if (result.exitCode !== 0) {
  process.exitCode = result.exitCode;
}
`;

const MCP_BIN_SCRIPT = `#!/usr/bin/env node
import { parseMcpCliArgs } from "../mcp/dist/bin.js";
import { startHttpMcpServer, startStdioMcpServer } from "@x-guru/mcp";

const installShutdown = (closeFn) => {
  const stop = () => void closeFn().catch(() => {}).finally(() => process.exit(0));
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
};
const parsed = parseMcpCliArgs(process.argv.slice(2));
if (parsed.mode === "http") {
  const running = await startHttpMcpServer({ dataDir: parsed.dataDir, host: parsed.host, port: parsed.port });
  installShutdown(running.close);
  process.stderr.write(\`xguru-mcp listening on \${running.url}\\n\`);
} else {
  const running = await startStdioMcpServer({ dataDir: parsed.dataDir });
  installShutdown(running.close);
}
`;

/** @param {string} targetPath @param {string} label */
function assertExists(targetPath, label) {
  if (!existsSync(targetPath)) {
    throw new Error(`Missing required ${label} at ${targetPath}. Run "bun run build" first.`);
  }
}

/** @param {string} filePath @param {string} content */
function writeExecutable(filePath, content) {
  writeFileSync(filePath, content, "utf8");
  chmodSync(filePath, 0o755);
}

/** @param {string} targetPackagesDir @param {string} version @param {boolean} includeCharts */
function stageWorkspacePackages(targetPackagesDir, version, includeCharts) {
  const coreSrcPkg = readJsonObject(join(repoRoot, "packages", "core", "package.json"));
  const coreDistSrc = join(repoRoot, "packages", "core", "dist");
  const coreMigrationsSrc = join(repoRoot, "packages", "core", "src", "db", "migrations");
  assertExists(coreDistSrc, "@x-guru/core dist");
  assertExists(coreMigrationsSrc, "Drizzle SQLite migrations");

  const coreDest = join(targetPackagesDir, "core");
  mkdirSync(coreDest, { recursive: true });
  cpSync(coreDistSrc, join(coreDest, "dist"), { recursive: true, dereference: true });
  cpSync(coreMigrationsSrc, join(coreDest, "dist", "db", "migrations"), {
    recursive: true,
    dereference: true,
  });
  writeJson(join(coreDest, "package.json"), {
    name: "@x-guru/core",
    version,
    private: true,
    type: "module",
    exports: coreSrcPkg["exports"],
    dependencies: readStringDependencies(coreSrcPkg),
  });

  if (!includeCharts) {
    return;
  }
  const chartsSrcPkg = readJsonObject(join(repoRoot, "packages", "charts", "package.json"));
  const chartsDistSrc = join(repoRoot, "packages", "charts", "dist");
  assertExists(chartsDistSrc, "@x-guru/charts dist");
  const chartsDest = join(targetPackagesDir, "charts");
  mkdirSync(chartsDest, { recursive: true });
  cpSync(chartsDistSrc, join(chartsDest, "dist"), { recursive: true, dereference: true });
  const chartsDeps = readStringDependencies(chartsSrcPkg);
  chartsDeps["@x-guru/core"] = "file:../core";
  writeJson(join(chartsDest, "package.json"), {
    name: "@x-guru/charts",
    version,
    private: true,
    type: "module",
    sideEffects: false,
    exports: chartsSrcPkg["exports"],
    dependencies: chartsDeps,
  });
}

/** @param {string} appName @param {string} destDir @param {string} version @param {boolean} includeCharts */
function stageAppDist(appName, destDir, version, includeCharts) {
  const appDistSrc = join(repoRoot, "apps", appName, "dist");
  assertExists(appDistSrc, `@x-guru/${appName} dist`);
  const srcPkg = readJsonObject(join(repoRoot, "apps", appName, "package.json"));
  mkdirSync(destDir, { recursive: true });
  cpSync(appDistSrc, join(destDir, "dist"), { recursive: true, dereference: true });

  const deps = readStringDependencies(srcPkg);
  deps["@x-guru/core"] = "file:../packages/core";
  if (includeCharts) {
    deps["@x-guru/charts"] = "file:../packages/charts";
  }
  writeJson(join(destDir, "package.json"), {
    name: `@x-guru/${appName}`,
    version,
    private: true,
    type: "module",
    exports: srcPkg["exports"],
    dependencies: deps,
  });
}

/** @param {string} stageRoot @param {string} version @returns {string} */
function stageWebServerBundle(stageRoot, version) {
  const dirName = `x-guru-web-server-${version}`;
  const bundleDir = join(stageRoot, dirName);
  const webDistSrc = join(repoRoot, "apps", "web", "dist");
  assertExists(webDistSrc, "@x-guru/web dist");

  mkdirSync(bundleDir, { recursive: true });
  stageWorkspacePackages(join(bundleDir, "packages"), version, false);
  stageAppDist("server", join(bundleDir, "server"), version, false);
  cpSync(webDistSrc, join(bundleDir, "web-dist"), { recursive: true, dereference: true });
  writeExecutable(join(bundleDir, "start.mjs"), WEB_SERVER_START_SCRIPT);
  writeJson(join(bundleDir, "package.json"), {
    name: "x-guru-web-server",
    version,
    private: true,
    type: "module",
    scripts: { start: "node ./start.mjs" },
    dependencies: { "@x-guru/core": "file:./packages/core", "@x-guru/server": "file:./server" },
  });
  writeFileSync(
    join(bundleDir, "README.txt"),
    `X-Guru Web + Server (${version})\n1. bun install --production (or npm install --omit=dev)\n2. bun run start (PORT, HOST, XGURU_DATA_DIR supported)\n`,
    "utf8",
  );
  return dirName;
}

/** @param {string} stageRoot @param {string} version @param {"cli" | "mcp"} kind @returns {string} */
function stageToolBundle(stageRoot, version, kind) {
  const dirName = `x-guru-${kind}-${version}`;
  const bundleDir = join(stageRoot, dirName);
  const binName = kind === "cli" ? "xguru" : "xguru-mcp";

  mkdirSync(join(bundleDir, "bin"), { recursive: true });
  stageWorkspacePackages(join(bundleDir, "packages"), version, true);
  stageAppDist(kind, join(bundleDir, kind), version, true);
  writeExecutable(
    join(bundleDir, "bin", `${binName}.mjs`),
    kind === "cli" ? CLI_BIN_SCRIPT : MCP_BIN_SCRIPT,
  );
  writeJson(join(bundleDir, "package.json"), {
    name: `x-guru-${kind}`,
    version,
    private: true,
    type: "module",
    bin: { [binName]: `./bin/${binName}.mjs` },
    dependencies: {
      "@x-guru/charts": "file:./packages/charts",
      "@x-guru/core": "file:./packages/core",
      [`@x-guru/${kind}`]: `file:./${kind}`,
    },
  });
  writeFileSync(
    join(bundleDir, "README.txt"),
    `X-Guru ${binName} (${version})\n1. bun install --production (or npm install --omit=dev)\n2. ./bin/${binName}.mjs\n`,
    "utf8",
  );
  return dirName;
}

/** @param {string} stageRoot @param {string} version @returns {string} */
function stageSkillsBundle(stageRoot, version) {
  const dirName = `x-guru-skills-${version}`;
  const bundleDir = join(stageRoot, dirName);
  const skillsSrc = join(repoRoot, "skills");
  assertExists(skillsSrc, "10-Robot skills directory");

  mkdirSync(bundleDir, { recursive: true });
  cpSync(skillsSrc, bundleDir, { recursive: true, dereference: true });
  const skillNames = readdirSync(bundleDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(bundleDir, entry.name, "SKILL.md")))
    .map((entry) => entry.name);
  const skillDirs = sortByKey(skillNames, (name) => name);

  if (skillDirs.length !== 10) {
    throw new Error(`Expected 10 robot skills in ${skillsSrc}, found ${String(skillDirs.length)}.`);
  }
  writeJson(join(bundleDir, "manifest.json"), {
    name: "x-guru-skills",
    version,
    count: skillDirs.length,
    skills: skillDirs,
  });
  return dirName;
}

/** @param {string} stageRoot @param {string} dirName @param {string} outDir @returns {string} */
function createTarball(stageRoot, dirName, outDir) {
  const tarballName = `${dirName}.tar.gz`;
  execFileSync("tar", ["-czf", join(outDir, tarballName), "-C", stageRoot, dirName], {
    stdio: "inherit",
    env: { ...process.env, COPYFILE_DISABLE: "1" },
  });
  return tarballName;
}

const argv = process.argv.slice(2);
const rootPkg = readJsonObject(join(repoRoot, "package.json"));
const fallbackVersion = typeof rootPkg["version"] === "string" ? rootPkg["version"] : "0.0.1";
const version = normalizeReleaseVersion(
  readCliFlagValue(argv, "--version") ?? process.env["XGURU_RELEASE_VERSION"],
  fallbackVersion,
);
const outDir = resolve(
  readCliFlagValue(argv, "--out-dir") ?? join(repoRoot, "out", "release", "bundles"),
);
const stageRoot = join(outDir, ".stage");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(stageRoot, { recursive: true });

try {
  const bundleDirs = [
    stageWebServerBundle(stageRoot, version),
    stageToolBundle(stageRoot, version, "cli"),
    stageToolBundle(stageRoot, version, "mcp"),
    stageSkillsBundle(stageRoot, version),
  ];
  const entries = bundleDirs.map((dirName) => {
    const filename = createTarball(stageRoot, dirName, outDir);
    return { filename, sha256: sha256File(join(outDir, filename)) };
  });
  const formatted = formatSha256Sums(entries);
  writeFileSync(join(outDir, "SHA256SUMS.txt"), formatted, "utf8");
  console.log(`Packaged ${String(entries.length)} release tarballs into ${outDir}:\n${formatted}`);
} finally {
  rmSync(stageRoot, { recursive: true, force: true });
}
