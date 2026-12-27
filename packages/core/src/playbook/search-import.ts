import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { PLAYBOOK_CHAPTER_CATALOG, renderOssChapterMarkdown } from "./catalog.js";
import {
  MAX_CHAPTER_NUMBER,
  MIN_CHAPTER_NUMBER,
  assertPathConfinedToDir,
  getPlaybookStatus,
  normalizeChapterNumber,
  readLocalChapterMarkdown,
  resolveConfinedChapterFilePath,
  resolvePlaybookChaptersDir,
  resolvePlaybookDataDir,
} from "./store.js";
import type {
  PlaybookChapterReference,
  PlaybookImportEntry,
  PlaybookImportResult,
  PlaybookImportSkipped,
  PlaybookSearchMatch,
  PlaybookSearchResult,
  PlaybookStoreOptions,
} from "./types.js";

function tokenizeQuery(query: string): string[] {
  const raw = query
    .toLowerCase()
    .split(/[^a-z0-9_+-]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  return [...new Set(raw)];
}

function extractSnippet(text: string, terms: readonly string[], fullQuery: string): string {
  const normalized = text.replaceAll(/\s+/gu, " ").trim();
  const lower = normalized.toLowerCase();
  let matchIdx = fullQuery.length >= 2 ? lower.indexOf(fullQuery.toLowerCase()) : -1;
  if (matchIdx < 0) {
    for (const term of terms) {
      const idx = lower.indexOf(term);
      if (idx >= 0 && (matchIdx < 0 || idx < matchIdx)) {
        matchIdx = idx;
      }
    }
  }
  if (matchIdx < 0) {
    return normalized.slice(0, 220);
  }
  const start = Math.max(0, matchIdx - 60);
  const end = Math.min(normalized.length, matchIdx + 180);
  return `${start > 0 ? "..." : ""}${normalized.slice(start, end).trim()}${end < normalized.length ? "..." : ""}`;
}

function scoreTermAgainstFields(
  term: string,
  fields: { title: string; tags: string; summary: string; body: string },
): number {
  let delta = 0;
  if (fields.title.includes(term)) {
    delta += 5;
  }
  if (fields.tags.includes(term)) {
    delta += 4;
  }
  if (fields.summary.includes(term)) {
    delta += 3;
  }
  if (fields.body.includes(term)) {
    delta += 2;
  }
  return delta;
}

function scoreChapterForQuery(
  ref: PlaybookChapterReference,
  bodyMarkdown: string,
  terms: readonly string[],
  lowerQuery: string,
): { readonly score: number; readonly matchedTerms: readonly string[] } {
  const fields = {
    title: ref.title.toLowerCase(),
    summary: ref.summary.toLowerCase(),
    tags: ref.tags.join(" ").toLowerCase(),
    body: bodyMarkdown.toLowerCase(),
  };

  let score = 0;
  if (lowerQuery.length >= 2) {
    if (fields.title.includes(lowerQuery)) {
      score += 12;
    }
    if (fields.summary.includes(lowerQuery)) {
      score += 8;
    }
    if (fields.body.includes(lowerQuery)) {
      score += 6;
    }
  }

  const matchedTerms: string[] = [];
  for (const term of terms) {
    const delta = scoreTermAgainstFields(term, fields);
    if (delta > 0) {
      score += delta;
      matchedTerms.push(term);
    }
  }
  return { score, matchedTerms };
}

export function searchPlaybook(
  query: string,
  options: PlaybookStoreOptions & { readonly maxResults?: number } = {},
): PlaybookSearchResult {
  const trimmed = query.trim();
  const maxResults = Math.max(1, Math.min(27, Math.trunc(options.maxResults ?? 6)));
  if (trimmed.length === 0) {
    return { query: "", totalMatches: 0, matches: [] };
  }

  const terms = tokenizeQuery(trimmed);
  const lowerQuery = trimmed.toLowerCase();
  const chaptersDir = resolvePlaybookChaptersDir(options);
  const matches: PlaybookSearchMatch[] = [];

  for (const ref of PLAYBOOK_CHAPTER_CATALOG) {
    const local = readLocalChapterMarkdown(chaptersDir, ref.chapter);
    const source = local === null ? "oss_reference" : "local_full";
    const body = local === null ? renderOssChapterMarkdown(ref) : local.markdown;
    const { score, matchedTerms } = scoreChapterForQuery(ref, body, terms, lowerQuery);
    if (score > 0) {
      matches.push({
        chapter: ref.chapter,
        title: ref.title,
        source,
        score,
        snippet: extractSnippet(body, terms, trimmed),
        matchedTerms,
        tags: ref.tags,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.chapter.localeCompare(b.chapter));
  return {
    query: trimmed,
    totalMatches: matches.length,
    matches: matches.slice(0, maxResults),
  };
}

function inferChapterFromFilename(filePath: string): string | null {
  const name = basename(filePath);
  if (!name.toLowerCase().endsWith(".md")) {
    return null;
  }
  const stem = name.slice(0, -3);
  const match = /^(?:ch(?:apter)?[-_\s]*)?(\d{1,2})(?:$|[\s._-])/iu.exec(stem);
  if (match === null || match[1] === undefined) {
    return null;
  }
  const parsed = Math.trunc(Number(match[1]));
  if (!Number.isInteger(parsed) || parsed < MIN_CHAPTER_NUMBER || parsed > MAX_CHAPTER_NUMBER) {
    return null;
  }
  return String(parsed).padStart(2, "0");
}

function writeAtomicUtf8File(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;
  writeFileSync(tempPath, content, "utf8");
  renameSync(tempPath, filePath);
}

function collectCandidateMarkdownFiles(sourcePath: string): string[] {
  const resolvedSource = resolve(sourcePath);
  if (!existsSync(resolvedSource)) {
    throw new Error(`Playbook import source not found: ${resolvedSource}`);
  }
  const stat = statSync(resolvedSource);
  if (stat.isFile()) {
    return [resolvedSource];
  }
  if (!stat.isDirectory()) {
    throw new Error(`Playbook import source must be a file or directory: ${resolvedSource}`);
  }
  return readdirSync(resolvedSource, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
    .map((entry) => join(resolvedSource, entry.name))
    .toSorted((a, b) => a.localeCompare(b));
}

function importSingleChapterFile(
  file: string,
  chaptersDir: string,
  explicitChapter: string | number | undefined,
):
  | { readonly ok: true; readonly entry: PlaybookImportEntry }
  | { readonly ok: false; readonly skipped: PlaybookImportSkipped } {
  const chapter =
    explicitChapter === undefined
      ? inferChapterFromFilename(file)
      : normalizeChapterNumber(explicitChapter);
  if (chapter === null) {
    return {
      ok: false,
      skipped: {
        sourceFile: file,
        reason: "Filename must start with chapter number 00..26 (e.g. 04.md or 04-intro.md).",
      },
    };
  }
  const content = readFileSync(file, "utf8");
  if (content.trim().length === 0) {
    return { ok: false, skipped: { sourceFile: file, reason: "Markdown file is empty." } };
  }
  const dest = resolveConfinedChapterFilePath(chaptersDir, chapter);
  writeAtomicUtf8File(dest, content);
  return {
    ok: true,
    entry: {
      chapter,
      sourceFile: file,
      destinationPath: dest,
      bytes: Buffer.byteLength(content, "utf8"),
    },
  };
}

export function importPlaybookChapters(
  sourcePath: string,
  options: PlaybookStoreOptions & { readonly chapter?: string | number } = {},
): PlaybookImportResult {
  const dataDir = resolvePlaybookDataDir(options);
  const chaptersDir = resolvePlaybookChaptersDir(options);
  mkdirSync(chaptersDir, { recursive: true });
  assertPathConfinedToDir(dataDir, chaptersDir, "Playbook chapters directory");

  const files = collectCandidateMarkdownFiles(sourcePath);
  if (options.chapter !== undefined && files.length > 1) {
    throw new Error("The --chapter option can only be used when importing a single markdown file.");
  }

  const imported: PlaybookImportEntry[] = [];
  const skipped: PlaybookImportSkipped[] = [];
  for (const file of files) {
    const outcome = importSingleChapterFile(file, chaptersDir, options.chapter);
    if (outcome.ok) {
      imported.push(outcome.entry);
    } else {
      skipped.push(outcome.skipped);
    }
  }

  return {
    chaptersDir,
    imported,
    skipped,
    status: getPlaybookStatus(options),
  };
}
