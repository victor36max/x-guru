import { int, obj, opt, str } from "@earendil-works/pi-schema";
import { listPlaybookIndex, readPlaybookChapter, searchPlaybook } from "@x-guru/core/playbook";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

/**
 * 3 OSS-clean Playbook Chapter tools covering all 27 chapters (`00`..`26`),
 * reading local verbatim markdown overlays under `<XGURU_DATA_DIR>/playbook/chapters/<NN>.md`
 * when installed (with path-traversal confinement) and falling back to original OSS reference briefs.
 */
export function createPlaybookAgentTools(deps: AgentToolDeps): XguruAgentTool[] {
  const indexTool = defineXguruTool({
    name: "xguru_playbook_index",
    label: "Playbook Chapter Index",
    description:
      'List all 27 X-Guru playbook chapters ("00".."26", including Companion Guides) with title, summary, tags, and source ("local_full" | "oss_reference").',
    parameters: obj({}),
    run: () => {
      const chapters = listPlaybookIndex({ dataDir: deps.getDataDir() });
      return {
        totalChapters: chapters.length,
        localFullCount: chapters.filter((c) => c.source === "local_full").length,
        ossReferenceCount: chapters.filter((c) => c.source === "oss_reference").length,
        chapters,
      };
    },
  });

  const readChapterTool = defineXguruTool({
    name: "xguru_playbook_read_chapter",
    label: "Read Playbook Chapter",
    description:
      'Read a specific playbook chapter ("00".."26"). Returns local full markdown when installed under <XGURU_DATA_DIR>/playbook/chapters/<NN>.md, or the OSS structured reference brief otherwise.',
    parameters: obj({
      chapter: str({
        minLength: 1,
        description: 'Chapter number "00".."26" (e.g. "04", "16", "26").',
      }),
    }),
    run: (args) => readPlaybookChapter(args.chapter, { dataDir: deps.getDataDir() }),
  });

  const searchTool = defineXguruTool({
    name: "xguru_playbook_search",
    label: "Search Playbook Chapters",
    description:
      "Search across installed local full chapters and the OSS structured reference index, returning ranked matches with chapter numbers and snippets.",
    parameters: obj({
      query: str({ minLength: 1, description: "Search keywords or framework name." }),
      maxResults: opt(int({ minimum: 1, maximum: 27 })),
    }),
    run: (args) =>
      searchPlaybook(args.query, {
        dataDir: deps.getDataDir(),
        maxResults: args.maxResults,
      }),
  });

  return [indexTool, readChapterTool, searchTool];
}
