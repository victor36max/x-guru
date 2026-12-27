import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  applyEnvOverrides,
  formatSha256Sums,
  normalizeReleaseVersion,
  readCliFlagValue,
  resolveMacSigningPlan,
  sha256File,
  spawnAndWaitForLine,
} from "./release-utils.mjs";

const repoRoot = resolve(import.meta.dirname, "..");

function verifyReleaseUtilsSelfCheck() {
  assert.equal(normalizeReleaseVersion("v1.2.3", "0.0.1"), "1.2.3");
  assert.equal(normalizeReleaseVersion(null, "0.0.1"), "0.0.1");
  assert.throws(() => normalizeReleaseVersion("../bad", "0.0.1"), /Invalid release version/u);

  const unsigned = resolveMacSigningPlan({});
  assert.equal(unsigned.mode, "unsigned");
  assert.deepEqual(unsigned.extraBuilderArgs, [
    "-c.mac.identity=null",
    "-c.mac.hardenedRuntime=false",
    "-c.mac.notarize=false",
  ]);
  assert.equal(resolveMacSigningPlan({ CSC_LINK: "c", CSC_KEY_PASSWORD: "p" }).mode, "signed");
  assert.equal(
    resolveMacSigningPlan({
      CSC_LINK: "c",
      CSC_KEY_PASSWORD: "p",
      APPLE_ID: "a@b.com",
      APPLE_APP_SPECIFIC_PASSWORD: "pw",
      APPLE_TEAM_ID: "T1",
    }).mode,
    "signed_and_notarized",
  );
  assert.deepEqual(applyEnvOverrides({ K: "1", D: "x" }, { D: null, A: "2" }), { K: "1", A: "2" });
  assert.equal(
    formatSha256Sums([
      { filename: "b.zip", sha256: "222" },
      { filename: "a.dmg", sha256: "111" },
    ]),
    "111  a.dmg\n222  b.zip\n",
  );
}

/** @param {string} dir */
function assertNoWorkspaceSpecifiers(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") {
      continue;
    }
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      assertNoWorkspaceSpecifiers(fullPath);
    } else if (
      entry.isFile() &&
      entry.name === "package.json" &&
      readFileSync(fullPath, "utf8").includes("workspace:")
    ) {
      throw new Error(`Found unresolved workspace: specifier in ${fullPath}`);
    }
  }
}

/** @param {string} cwd */
function installProdDeps(cwd) {
  execFileSync("bun", ["install", "--production"], { cwd, stdio: "pipe" });
}

/** @param {string} bundleDir @param {string} dataDir */
async function verifyWebServer(bundleDir, dataDir) {
  assertNoWorkspaceSpecifiers(bundleDir);
  installProdDeps(bundleDir);
  const started = await spawnAndWaitForLine("node", ["./start.mjs"], {
    cwd: bundleDir,
    env: applyEnvOverrides(process.env, {
      HOST: "127.0.0.1",
      PORT: "0",
      XGURU_SERVER_PORT: null,
      XGURU_WEB_DIST_DIR: null,
      XGURU_MIGRATIONS_DIR: null,
      XGURU_DATA_DIR: dataDir,
    }),
    stream: "stdout",
    pattern: /listening on (http:\/\/127\.0\.0\.1:\d+)/u,
  });
  try {
    const baseUrl = started.match[1];
    assert.ok(baseUrl !== undefined, "Could not parse listening URL from web-server bundle.");
    const [healthRes, indexRes] = await Promise.all([
      fetch(`${baseUrl}/health`),
      fetch(`${baseUrl}/`),
    ]);
    assert.equal(healthRes.status, 200);
    assert.equal(indexRes.status, 200);
    assert.ok((await indexRes.text()).toLowerCase().includes("<!doctype html>"));
  } finally {
    await started.stop();
  }
}

/** @param {string} bundleDir @param {string} dataDir */
function verifyCli(bundleDir, dataDir) {
  assertNoWorkspaceSpecifiers(bundleDir);
  installProdDeps(bundleDir);
  const env = { ...process.env, XGURU_DATA_DIR: dataDir };
  const helpOut = execFileSync("node", ["./bin/xguru.mjs", "--help"], {
    cwd: bundleDir,
    encoding: "utf8",
    env,
  });
  assert.ok(helpOut.includes("xguru"));
  const statusOut = execFileSync("node", ["./bin/xguru.mjs", "--json", "status"], {
    cwd: bundleDir,
    encoding: "utf8",
    env,
  });
  /** @type {unknown} */
  const parsed = JSON.parse(statusOut);
  assert.ok(typeof parsed === "object" && parsed !== null);
}

/** @param {string} bundleDir @param {string} dataDir */
async function verifyMcp(bundleDir, dataDir) {
  assertNoWorkspaceSpecifiers(bundleDir);
  installProdDeps(bundleDir);
  const started = await spawnAndWaitForLine(
    "node",
    ["./bin/xguru-mcp.mjs", "--http", "--host", "127.0.0.1", "--port", "0", "--data-dir", dataDir],
    {
      cwd: bundleDir,
      env: { ...process.env, XGURU_DATA_DIR: dataDir },
      stream: "stderr",
      pattern: /xguru-mcp listening on (http:\/\/127\.0\.0\.1:\d+\/mcp)/u,
    },
  );
  await started.stop();
}

/** @param {string} bundleDir */
function verifySkills(bundleDir) {
  const manifestPath = join(bundleDir, "manifest.json");
  assert.ok(existsSync(manifestPath) && existsSync(join(bundleDir, "README.md")));
  /** @type {unknown} */
  const parsed = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.ok(
    typeof parsed === "object" &&
      parsed !== null &&
      "skills" in parsed &&
      Array.isArray(parsed.skills) &&
      parsed.skills.length === 10,
  );
  for (const skillName of parsed.skills) {
    if (typeof skillName !== "string") {
      throw new TypeError("Invalid skill name in manifest.json");
    }
    const skillMd = join(bundleDir, skillName, "SKILL.md");
    assert.ok(existsSync(skillMd) && statSync(skillMd).size > 0);
  }
}

/** @param {string} bundlesDir @returns {string[]} */
function verifyChecksums(bundlesDir) {
  const checksumPath = join(bundlesDir, "SHA256SUMS.txt");
  assert.ok(existsSync(checksumPath), `Missing ${checksumPath}. Run "bun run release:bundles".`);
  const lines = readFileSync(checksumPath, "utf8")
    .trim()
    .split("\n")
    .filter((line) => line.length > 0);
  assert.equal(lines.length, 4, "Expected 4 entries in SHA256SUMS.txt");
  return lines.map((line) => {
    const match = line.match(/^([a-f0-9]{64}) {2}(.+)$/u);
    assert.ok(match !== null && match[1] !== undefined && match[2] !== undefined);
    assert.equal(sha256File(join(bundlesDir, match[2])), match[1]);
    return match[2];
  });
}

verifyReleaseUtilsSelfCheck();
const bundlesDir = resolve(
  readCliFlagValue(process.argv.slice(2), "--dir") ?? join(repoRoot, "out", "release", "bundles"),
);
const tarballs = verifyChecksums(bundlesDir);
const tempRoot = mkdtempSync(join(tmpdir(), "xguru-release-verify-"));
const dataDir = join(tempRoot, "data");

/** @param {string} prefix */
const findExtractedDir = (prefix) => {
  const match = readdirSync(tempRoot).find((name) => name.startsWith(prefix));
  assert.ok(match !== undefined, `Missing extracted dir with prefix "${prefix}"`);
  return join(tempRoot, match);
};

try {
  for (const tarball of tarballs) {
    execFileSync("tar", ["-xzf", join(bundlesDir, tarball), "-C", tempRoot], { stdio: "inherit" });
  }
  verifySkills(findExtractedDir("x-guru-skills-"));
  await verifyWebServer(findExtractedDir("x-guru-web-server-"), dataDir);
  verifyCli(findExtractedDir("x-guru-cli-"), dataDir);
  await verifyMcp(findExtractedDir("x-guru-mcp-"), dataDir);
  console.log(
    JSON.stringify({
      ok: true,
      verifiedTarballs: tarballs,
      checks: [
        "utils",
        "sha256",
        "skills(10)",
        "web-server(/health,/)",
        "cli(--help,status)",
        "mcp(http)",
      ],
    }),
  );
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}
