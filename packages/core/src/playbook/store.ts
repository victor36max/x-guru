import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { resolveDataDir } from "../node.js";
import {
  PLAYBOOK_CHAPTER_CATALOG,
  PLAYBOOK_CHAPTER_MAP,
  renderOssChapterMarkdown,
} from "./catalog.js";
import type {
  PlaybookChapterDocument,
  PlaybookChapterSummary,
  PlaybookStatus,
  PlaybookStoreOptions,
} from "./types.js";

export const MIN_CHAPTER_NUMBER = 0;
export const MAX_CHAPTER_NUMBER = 26;

function isSymbolicLinkPath(targetPath: string): boolean {
  try {
    return lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

export function resolvePlaybookDataDir(options: PlaybookStoreOptions = {}): string {
  if (options.dataDir !== undefined && options.dataDir.trim().length > 0) {
    return resolve(options.dataDir.trim());
  }
  return resolve(resolveDataDir(options.env));
}

export function resolvePlaybookChaptersDir(options: PlaybookStoreOptions = {}): string {
  return join(resolvePlaybookDataDir(options), "playbook", "chapters");
}

export function normalizeChapterNumber(input: string | number): string {
  if (typeof input === "number") {
    if (!Number.isInteger(input) || input < MIN_CHAPTER_NUMBER || input > MAX_CHAPTER_NUMBER) {
      throw new Error(
        `Invalid playbook chapter number "${String(input)}": expected integer 00..26.`,
      );
    }
    return String(input).padStart(2, "0");
  }

  const trimmed = input.trim();
  if (
    trimmed.length === 0 ||
    trimmed.includes("..") ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0")
  ) {
    throw new Error(
      `Invalid playbook chapter identifier "${input}": path traversal and separators are not allowed.`,
    );
  }

  const match = /^(?:ch(?:apter)?[-_\s]*)?(\d{1,2})(?:\.md)?$/iu.exec(trimmed);
  if (match === null || match[1] === undefined) {
    throw new Error(
      `Invalid playbook chapter identifier "${input}": expected chapter number 00..26.`,
    );
  }

  const parsed = Math.trunc(Number(match[1]));
  if (!Number.isInteger(parsed) || parsed < MIN_CHAPTER_NUMBER || parsed > MAX_CHAPTER_NUMBER) {
    throw new Error(
      `Playbook chapter "${input}" is out of range: expected 00..${String(MAX_CHAPTER_NUMBER)}.`,
    );
  }
  return String(parsed).padStart(2, "0");
}

export function assertPathConfinedToDir(
  rootDir: string,
  candidatePath: string,
  label: string,
): string {
  const resolvedRoot = resolve(rootDir);
  const resolvedCandidate = resolve(candidatePath);
  const rel = relative(resolvedRoot, resolvedCandidate);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`${label} escapes XGURU_DATA_DIR (${resolvedRoot}); path traversal rejected.`);
  }
  if (isSymbolicLinkPath(resolvedCandidate)) {
    throw new Error(`${label} cannot target a symbolic link.`);
  }
  if (existsSync(resolvedRoot)) {
    const realRoot = realpathSync(resolvedRoot);
    let ancestor = existsSync(resolvedCandidate) ? resolvedCandidate : dirname(resolvedCandidate);
    while (!existsSync(ancestor)) {
      const parent = dirname(ancestor);
      if (parent === ancestor) {
        break;
      }
      ancestor = parent;
    }
    if (existsSync(ancestor)) {
      const realRel = relative(realRoot, realpathSync(ancestor));
      if (realRel.startsWith("..") || isAbsolute(realRel)) {
        throw new Error(`${label} resolves outside XGURU_DATA_DIR (${realRoot}) via symlink.`);
      }
    }
  }
  return resolvedCandidate;
}

export function resolveConfinedChapterFilePath(
  chaptersDir: string,
  chapterInput: string | number,
): string {
  const chapter = normalizeChapterNumber(chapterInput);
  const candidate = join(resolve(chaptersDir), `${chapter}.md`);
  return assertPathConfinedToDir(chaptersDir, candidate, `Playbook chapter ${chapter}`);
}

export function readLocalChapterMarkdown(
  chaptersDir: string,
  chapter: string,
): { readonly markdown: string; readonly localPath: string } | null {
  const filePath = resolveConfinedChapterFilePath(chaptersDir, chapter);
  if (!existsSync(filePath)) {
    return null;
  }
  const stat = statSync(filePath);
  if (!stat.isFile()) {
    return null;
  }
  const markdown = readFileSync(filePath, "utf8");
  if (markdown.trim().length === 0) {
    return null;
  }
  return { markdown, localPath: filePath };
}

export function listPlaybookIndex(options: PlaybookStoreOptions = {}): PlaybookChapterSummary[] {
  const chaptersDir = resolvePlaybookChaptersDir(options);
  return PLAYBOOK_CHAPTER_CATALOG.map((ref) => {
    const local = readLocalChapterMarkdown(chaptersDir, ref.chapter);
    return {
      chapter: ref.chapter,
      number: ref.number,
      slug: ref.slug,
      title: ref.title,
      stageRelevance: ref.stageRelevance,
      summary: ref.summary,
      tags: ref.tags,
      source: local === null ? "oss_reference" : "local_full",
      localPath: local?.localPath ?? null,
    };
  });
}

export function readPlaybookChapter(
  chapterInput: string | number,
  options: PlaybookStoreOptions = {},
): PlaybookChapterDocument {
  const chapter = normalizeChapterNumber(chapterInput);
  const ref = PLAYBOOK_CHAPTER_MAP.get(chapter);
  if (ref === undefined) {
    throw new Error(`Playbook chapter ${chapter} not found in catalog.`);
  }
  const chaptersDir = resolvePlaybookChaptersDir(options);
  const local = readLocalChapterMarkdown(chaptersDir, chapter);
  return {
    chapter: ref.chapter,
    number: ref.number,
    slug: ref.slug,
    title: ref.title,
    stageRelevance: ref.stageRelevance,
    summary: ref.summary,
    tags: ref.tags,
    source: local === null ? "oss_reference" : "local_full",
    localPath: local?.localPath ?? null,
    markdown: local === null ? renderOssChapterMarkdown(ref) : local.markdown,
    reference: ref,
  };
}

export function getPlaybookStatus(options: PlaybookStoreOptions = {}): PlaybookStatus {
  const chaptersDir = resolvePlaybookChaptersDir(options);
  const index = listPlaybookIndex(options);
  const installedChapters = index.filter((c) => c.source === "local_full").map((c) => c.chapter);
  const missingChapters = index.filter((c) => c.source === "oss_reference").map((c) => c.chapter);
  return {
    chaptersDir,
    totalChapters: PLAYBOOK_CHAPTER_CATALOG.length,
    localFullCount: installedChapters.length,
    ossReferenceCount: missingChapters.length,
    installedChapters,
    missingChapters,
  };
}
