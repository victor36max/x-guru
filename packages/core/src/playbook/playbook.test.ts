import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PLAYBOOK_CHAPTER_CATALOG,
  getPlaybookStatus,
  importPlaybookChapters,
  listPlaybookIndex,
  normalizeChapterNumber,
  readPlaybookChapter,
  resolveConfinedChapterFilePath,
  resolvePlaybookChaptersDir,
  searchPlaybook,
} from "./index.js";

const tempDirs: string[] = [];

function makeTempDir(prefix = "xguru-playbook-"): string {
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

describe("Playbook OSS-clean catalog & chapter normalization", () => {
  it("contains all 27 chapters (00..26) with structured OSS reference metadata", () => {
    expect(PLAYBOOK_CHAPTER_CATALOG).toHaveLength(27);
    expect(PLAYBOOK_CHAPTER_CATALOG[0]?.chapter).toBe("00");
    expect(PLAYBOOK_CHAPTER_CATALOG[26]?.chapter).toBe("26");
    for (const [idx, chapter] of PLAYBOOK_CHAPTER_CATALOG.entries()) {
      expect(chapter.number).toBe(idx);
      expect(chapter.chapter).toBe(String(idx).padStart(2, "0"));
      expect(chapter.title.length).toBeGreaterThan(5);
      expect(chapter.summary.length).toBeGreaterThan(20);
      expect(chapter.keyPrinciples.length).toBeGreaterThanOrEqual(2);
      expect(chapter.formulasAndRules.length).toBeGreaterThanOrEqual(1);
      expect(chapter.tags.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("normalizes valid chapter identifiers and rejects path traversal or out-of-range inputs", () => {
    expect(normalizeChapterNumber(0)).toBe("00");
    expect(normalizeChapterNumber(4)).toBe("04");
    expect(normalizeChapterNumber("4")).toBe("04");
    expect(normalizeChapterNumber("ch16")).toBe("16");
    expect(normalizeChapterNumber("26.md")).toBe("26");

    expect(() => normalizeChapterNumber(-1)).toThrow(/Invalid playbook chapter/u);
    expect(() => normalizeChapterNumber(27)).toThrow(/Invalid playbook chapter/u);
    expect(() => normalizeChapterNumber("27")).toThrow(/out of range/u);
    expect(() => normalizeChapterNumber("")).toThrow(/path traversal/u);
    expect(() => normalizeChapterNumber("../04")).toThrow(/path traversal/u);
    expect(() => normalizeChapterNumber("04/../../etc/passwd")).toThrow(/path traversal/u);
    expect(() => normalizeChapterNumber("..\\04")).toThrow(/path traversal/u);
    expect(() => normalizeChapterNumber("chapter-abc")).toThrow(/Invalid playbook chapter/u);
  });
});

describe("Playbook local overlay & search", () => {
  it("falls back to OSS reference when local chapters are absent and overlays local_full when present", () => {
    const dataDir = makeTempDir();
    const indexBefore = listPlaybookIndex({ dataDir });
    expect(indexBefore).toHaveLength(27);
    expect(indexBefore.every((c) => c.source === "oss_reference")).toBe(true);

    const ossDoc = readPlaybookChapter("04", { dataDir });
    expect(ossDoc.source).toBe("oss_reference");
    expect(ossDoc.localPath).toBeNull();
    expect(ossDoc.markdown).toContain("4-Line Intro");

    const chaptersDir = resolvePlaybookChaptersDir({ dataDir });
    mkdirSync(chaptersDir, { recursive: true });
    writeFileSync(
      join(chaptersDir, "04.md"),
      "# Chapter 04 Local Full\n\nCustom local splinter note about xylophone metrics.\n",
      "utf8",
    );
    writeFileSync(join(chaptersDir, "05.md"), "   \n", "utf8");

    const localDoc = readPlaybookChapter(4, { dataDir });
    expect(localDoc.source).toBe("local_full");
    expect(localDoc.localPath).toBe(join(chaptersDir, "04.md"));
    expect(localDoc.markdown).toContain("xylophone metrics");
    expect(readPlaybookChapter("05", { dataDir }).source).toBe("oss_reference");

    const status = getPlaybookStatus({ dataDir });
    expect(status.localFullCount).toBe(1);
    expect(status.ossReferenceCount).toBe(26);
    expect(status.installedChapters).toEqual(["04"]);

    const searchLocal = searchPlaybook("xylophone", { dataDir });
    expect(searchLocal.totalMatches).toBe(1);
    expect(searchLocal.matches[0]).toMatchObject({ chapter: "04", source: "local_full" });

    const searchOss = searchPlaybook("shadowban", { dataDir, maxResults: 3 });
    expect(searchOss.matches.length).toBeGreaterThan(0);
    expect(searchOss.matches[0]?.chapter).toBe("26");
    expect(searchPlaybook("   ", { dataDir }).totalMatches).toBe(0);
  });
});

describe("Playbook symlink confinement & import", () => {
  it("rejects symlink escapes inside chapters directory", () => {
    const dataDir = makeTempDir();
    const outsideDir = makeTempDir("xguru-playbook-outside-");
    const outsideFile = join(outsideDir, "secret.md");
    writeFileSync(outsideFile, "top secret", "utf8");

    const chaptersDir = resolvePlaybookChaptersDir({ dataDir });
    mkdirSync(chaptersDir, { recursive: true });
    symlinkSync(outsideFile, join(chaptersDir, "04.md"));

    expect(() => resolveConfinedChapterFilePath(chaptersDir, "04")).toThrow(/symbolic link/u);
    expect(() => readPlaybookChapter("04", { dataDir })).toThrow(/symbolic link/u);
  });

  it("imports a directory of chapter markdown files and single files with explicit --chapter", () => {
    const dataDir = makeTempDir();
    const importSrcDir = makeTempDir("xguru-playbook-src-");
    writeFileSync(join(importSrcDir, "00-intro.md"), "# Ch 00 Local\nManifesto.", "utf8");
    writeFileSync(join(importSrcDir, "16_ten_robots.md"), "# Ch 16 Local\nRobots.", "utf8");
    writeFileSync(join(importSrcDir, "notes-no-num.md"), "# Ignored", "utf8");
    writeFileSync(join(importSrcDir, "07-empty.md"), "   ", "utf8");

    const dirResult = importPlaybookChapters(importSrcDir, { dataDir });
    expect(dirResult.imported).toHaveLength(2);
    expect(dirResult.skipped).toHaveLength(2);
    expect(dirResult.status.localFullCount).toBe(2);
    expect(dirResult.status.installedChapters).toEqual(["00", "16"]);

    const singleFile = join(importSrcDir, "companion.md");
    writeFileSync(singleFile, "# Ch 26 Local\nCompanion guide.", "utf8");
    const singleResult = importPlaybookChapters(singleFile, { dataDir, chapter: "26" });
    expect(singleResult.imported).toHaveLength(1);
    expect(singleResult.status.installedChapters).toEqual(["00", "16", "26"]);

    expect(() => importPlaybookChapters(join(importSrcDir, "missing.md"), { dataDir })).toThrow(
      /not found/u,
    );
    expect(() => importPlaybookChapters(importSrcDir, { dataDir, chapter: "01" })).toThrow(
      /single markdown file/u,
    );
  });
});
