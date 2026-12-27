import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveDesktopPaths } from "./index.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Packaged skills/ path resolution", () => {
  it("resolves packaged Resources/skills, env override, and repo skills/ cleanly", () => {
    const resourcesDir = createTempDir("xguru-packaged-res-");
    const packagedSkillDir = join(resourcesDir, "skills", "xguru-hook-lab");
    mkdirSync(packagedSkillDir, { recursive: true });
    writeFileSync(
      join(packagedSkillDir, "SKILL.md"),
      "---\nname: xguru-hook-lab\n---\nBody",
      "utf8",
    );

    const packaged = resolveDesktopPaths({
      currentDir: "/nonexistent/app/dist",
      resourcesPath: resourcesDir,
      isPackaged: true,
      env: { XGURU_DATA_DIR: createTempDir("xguru-paths-data-") },
    });
    expect(packaged.skillsDir).toBe(join(resourcesDir, "skills"));

    const overrideDir = createTempDir("xguru-override-skills-");
    mkdirSync(join(overrideDir, "xguru-batch-coach"), { recursive: true });
    writeFileSync(join(overrideDir, "xguru-batch-coach", "SKILL.md"), "# Skill", "utf8");
    const overridden = resolveDesktopPaths({
      currentDir: "/nonexistent/app/dist",
      resourcesPath: resourcesDir,
      isPackaged: true,
      env: {
        XGURU_DATA_DIR: createTempDir("xguru-paths-data2-"),
        XGURU_SKILLS_DIR: overrideDir,
      },
    });
    expect(overridden.skillsDir).toBe(overrideDir);

    const devPaths = resolveDesktopPaths({
      env: { XGURU_DATA_DIR: createTempDir("xguru-paths-dev-") },
    });
    expect(devPaths.skillsDir).toBe(resolve(import.meta.dirname, "../../../skills"));
  });
});
