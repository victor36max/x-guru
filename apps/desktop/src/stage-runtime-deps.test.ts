import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  REQUIRED_PI_OAUTH_MODULES,
  stageRuntimePackageTree,
  verifyStagedPiOAuthModules,
} from "../scripts/stage-runtime-deps.mjs";

function writePkg(
  nodeModulesDir: string,
  name: string,
  version: string,
  dependencies: Readonly<Record<string, string>> = {},
): string {
  const pkgDir = join(nodeModulesDir, ...name.split("/"));
  mkdirSync(pkgDir, { recursive: true });
  writeFileSync(
    join(pkgDir, "package.json"),
    JSON.stringify({ name, version, main: "index.cjs", dependencies }, null, 2),
    "utf8",
  );
  writeFileSync(
    join(pkgDir, "index.cjs"),
    `module.exports = { name: ${JSON.stringify(name)}, version: ${JSON.stringify(version)} };\n`,
    "utf8",
  );
  return pkgDir;
}

function readPkgVersion(pkgDir: string): string {
  const parsed: unknown = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
  if (typeof parsed === "object" && parsed !== null && "version" in parsed) {
    const version = parsed.version;
    if (typeof version === "string") {
      return version;
    }
  }
  return "";
}

function createConflictingFixture(workspaceRoot: string): void {
  const rootNm = join(workspaceRoot, "node_modules");
  writePkg(rootNm, "@scope/root", "1.0.0", {
    "@scope/token-providers": "^3.1127.0",
    "@scope/sso": "^3.974.2",
    "https-proxy-agent": "^9.1.0",
    gaxios: "^7.3.1",
  });
  writePkg(rootNm, "@scope/token-providers", "3.1127.0");
  const ssoDir = writePkg(rootNm, "@scope/sso", "3.974.2", {
    "@scope/token-providers": "^3.1193.0",
  });
  writePkg(join(ssoDir, "node_modules"), "@scope/token-providers", "3.1197.0");

  writePkg(rootNm, "https-proxy-agent", "9.1.0", { "agent-base": "^9.0.0" });
  writePkg(rootNm, "agent-base", "9.0.0");

  const gaxiosDir = writePkg(rootNm, "gaxios", "7.3.1", { "https-proxy-agent": "^7.0.1" });
  const proxyV7Dir = writePkg(join(gaxiosDir, "node_modules"), "https-proxy-agent", "7.0.6", {
    "agent-base": "^7.1.0",
  });
  writePkg(join(proxyV7Dir, "node_modules"), "agent-base", "7.1.4");
}

describe("stageRuntimePackageTree", () => {
  it("preserves conflicting nested transitive dependency versions and recurses their deps", () => {
    const tempDir = mkdtempSync(join(tmpdir(), "xguru-stage-deps-"));
    try {
      const workspaceRoot = join(tempDir, "workspace");
      const targetNm = join(tempDir, "staged-node-modules");
      createConflictingFixture(workspaceRoot);

      stageRuntimePackageTree(targetNm, ["@scope/root"], [workspaceRoot]);

      expect(readPkgVersion(join(targetNm, "@scope", "token-providers"))).toBe("3.1127.0");
      expect(
        readPkgVersion(
          join(targetNm, "@scope", "sso", "node_modules", "@scope", "token-providers"),
        ),
      ).toBe("3.1197.0");
      expect(readPkgVersion(join(targetNm, "https-proxy-agent"))).toBe("9.1.0");
      expect(readPkgVersion(join(targetNm, "agent-base"))).toBe("9.0.0");
      expect(readPkgVersion(join(targetNm, "gaxios", "node_modules", "https-proxy-agent"))).toBe(
        "7.0.6",
      );
      expect(
        readPkgVersion(
          join(
            targetNm,
            "gaxios",
            "node_modules",
            "https-proxy-agent",
            "node_modules",
            "agent-base",
          ),
        ),
      ).toBe("7.1.4");

      const reqFromGaxios = createRequire(join(targetNm, "gaxios", "package.json"));
      const reqFromProxyV7 = createRequire(
        join(targetNm, "gaxios", "node_modules", "https-proxy-agent", "package.json"),
      );
      expect(reqFromGaxios("https-proxy-agent/package.json")).toMatchObject({ version: "7.0.6" });
      expect(reqFromProxyV7("agent-base/package.json")).toMatchObject({ version: "7.1.4" });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe("verifyStagedPiOAuthModules", () => {
  it("requires all 10 pi-ai OAuth provider modules", () => {
    expect(REQUIRED_PI_OAUTH_MODULES).toHaveLength(10);
    const tempDir = mkdtempSync(join(tmpdir(), "xguru-verify-oauth-"));
    try {
      const oauthDir = join(tempDir, "@earendil-works", "pi-ai", "dist", "auth", "oauth");
      mkdirSync(oauthDir, { recursive: true });
      for (const fileName of REQUIRED_PI_OAUTH_MODULES) {
        writeFileSync(join(oauthDir, fileName), "export {};\n", "utf8");
      }

      expect(() => {
        verifyStagedPiOAuthModules(tempDir);
      }).not.toThrow();

      rmSync(join(oauthDir, "radius.js"));
      expect(() => {
        verifyStagedPiOAuthModules(tempDir);
      }).toThrow(/radius\.js/u);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
