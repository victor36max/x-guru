import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "./index.js";

const tempDirs: string[] = [];

function makeTempDir(prefix = "xguru-cli-playbook-"): string {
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

describe("xguru playbook CLI commands", () => {
  it("reports playbook status and imports local chapter markdown files in human and JSON modes", async () => {
    const dataDir = makeTempDir("xguru-cli-pb-data-");
    const srcDir = makeTempDir("xguru-cli-pb-src-");
    writeFileSync(join(srcDir, "04-intro.md"), "# Ch 04\nFour lines local.", "utf8");
    writeFileSync(join(srcDir, "README.md"), "# Skip me", "utf8");

    const beforeJson = await runCli(["--json", "playbook", "status"], { dataDir });
    expect(beforeJson.exitCode).toBe(0);
    expect(JSON.parse(beforeJson.stdout)).toMatchObject({
      totalChapters: 27,
      localFullCount: 0,
      ossReferenceCount: 27,
    });

    const beforeHuman = await runCli(["playbook", "status"], { dataDir });
    expect(beforeHuman.exitCode).toBe(0);
    expect(beforeHuman.stdout).toContain("Installed local full:  0 / 27");

    const imported = await runCli(["playbook", "import", srcDir], { dataDir });
    expect(imported.exitCode).toBe(0);
    expect(imported.stdout).toContain("Imported 1 chapter(s)");
    expect(imported.stdout).toContain("Skipped 1 file(s)");

    const singlePath = join(srcDir, "companion-guide.md");
    writeFileSync(singlePath, "# Ch 26\nHealth check local.", "utf8");
    const singleImport = await runCli(
      ["--json", "playbook", "import", singlePath, "--chapter", "26"],
      { dataDir },
    );
    expect(singleImport.exitCode).toBe(0);
    expect(JSON.parse(singleImport.stdout)).toMatchObject({
      status: { localFullCount: 2, installedChapters: ["04", "26"] },
    });

    const afterHuman = await runCli(["playbook", "status"], { dataDir });
    expect(afterHuman.exitCode).toBe(0);
    expect(afterHuman.stdout).toContain("Installed: 04, 26");
  });
});
