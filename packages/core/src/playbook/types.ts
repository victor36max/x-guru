import type { StageTier } from "../db/types.js";

export type PlaybookChapterSource = "local_full" | "oss_reference";

export interface PlaybookChapterReference {
  readonly chapter: string;
  readonly number: number;
  readonly slug: string;
  readonly title: string;
  readonly stageRelevance: readonly StageTier[];
  readonly summary: string;
  readonly keyPrinciples: readonly string[];
  readonly formulasAndRules: readonly string[];
  readonly tags: readonly string[];
}

export interface PlaybookChapterSummary {
  readonly chapter: string;
  readonly number: number;
  readonly slug: string;
  readonly title: string;
  readonly stageRelevance: readonly StageTier[];
  readonly summary: string;
  readonly tags: readonly string[];
  readonly source: PlaybookChapterSource;
  readonly localPath: string | null;
}

export interface PlaybookChapterDocument {
  readonly chapter: string;
  readonly number: number;
  readonly slug: string;
  readonly title: string;
  readonly stageRelevance: readonly StageTier[];
  readonly summary: string;
  readonly tags: readonly string[];
  readonly source: PlaybookChapterSource;
  readonly localPath: string | null;
  readonly markdown: string;
  readonly reference: PlaybookChapterReference;
}

export interface PlaybookSearchMatch {
  readonly chapter: string;
  readonly title: string;
  readonly source: PlaybookChapterSource;
  readonly score: number;
  readonly snippet: string;
  readonly matchedTerms: readonly string[];
  readonly tags: readonly string[];
}

export interface PlaybookSearchResult {
  readonly query: string;
  readonly totalMatches: number;
  readonly matches: readonly PlaybookSearchMatch[];
}

export interface PlaybookStatus {
  readonly chaptersDir: string;
  readonly totalChapters: number;
  readonly localFullCount: number;
  readonly ossReferenceCount: number;
  readonly installedChapters: readonly string[];
  readonly missingChapters: readonly string[];
}

export interface PlaybookImportEntry {
  readonly chapter: string;
  readonly sourceFile: string;
  readonly destinationPath: string;
  readonly bytes: number;
}

export interface PlaybookImportSkipped {
  readonly sourceFile: string;
  readonly reason: string;
}

export interface PlaybookImportResult {
  readonly chaptersDir: string;
  readonly imported: readonly PlaybookImportEntry[];
  readonly skipped: readonly PlaybookImportSkipped[];
  readonly status: PlaybookStatus;
}

export interface PlaybookStoreOptions {
  readonly dataDir?: string;
  readonly env?: Record<string, string | undefined>;
}
