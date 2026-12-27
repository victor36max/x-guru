import { PLAYBOOK_CHAPTERS_PART_1 } from "./catalog-part1.js";
import { PLAYBOOK_CHAPTERS_PART_2 } from "./catalog-part2.js";
import { PLAYBOOK_CHAPTERS_PART_3 } from "./catalog-part3.js";
import type { PlaybookChapterReference } from "./types.js";

/**
 * Original OSS-clean structured reference catalog covering all 27 playbook chapters
 * (`00` through `26`, including Companion Guides). Contains zero copyrighted verbatim
 * prose; users may optionally overlay local chapter markdown files under
 * `<XGURU_DATA_DIR>/playbook/chapters/<NN>.md`.
 */
export const PLAYBOOK_CHAPTER_CATALOG: readonly PlaybookChapterReference[] = [
  ...PLAYBOOK_CHAPTERS_PART_1,
  ...PLAYBOOK_CHAPTERS_PART_2,
  ...PLAYBOOK_CHAPTERS_PART_3,
];

export const PLAYBOOK_CHAPTER_MAP: ReadonlyMap<string, PlaybookChapterReference> = new Map(
  PLAYBOOK_CHAPTER_CATALOG.map((entry) => [entry.chapter, entry]),
);

export function renderOssChapterMarkdown(ref: PlaybookChapterReference): string {
  const lines: string[] = [
    `# ${ref.title}`,
    "",
    `> Source: X-Guru OSS Reference Brief (Chapter ${ref.chapter} · Stages: ${ref.stageRelevance.join(", ")})`,
    "",
    "## Summary",
    ref.summary,
    "",
    "## Key Principles",
    ...ref.keyPrinciples.map((principle) => `- ${principle}`),
    "",
    "## Formulas & Operational Rules",
    ...ref.formulasAndRules.map((rule) => `- ${rule}`),
    "",
    "## Tags",
    ref.tags.join(", "),
    "",
  ];
  return lines.join("\n");
}
