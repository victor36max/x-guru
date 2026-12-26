import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import { saveLocalCredentials } from "../xapi/credentials.js";
import {
  BYOK_PROVIDERS,
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  LIFE_INTERVIEW_VERBATIM_PROMPT,
  buildContextInjectedAiPrompt,
  buildLifeInterviewPrompt,
  cleanBilingualText,
  cleanRoughNoteToPlainEnglish,
  computeWordDiff,
  createByokAdapter,
  isByokProviderId,
  mineV2Comments,
  validateByokBaseUrl,
} from "./index.js";

const dbHarness = createTestDbHarness("xguru-ai-test-");
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-ai-creds-"));
  tempDirs.push(dir);
  return dir;
}

function makeMultiProviderFetch() {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("api.x.ai") || url.includes("api.openai.com")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: "OpenAI-compat" } }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          }),
          { status: 200 },
        ),
      );
    }
    if (url.includes("api.anthropic.com")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            content: [{ type: "text", text: "Claude ok" }],
            usage: { input_tokens: 12, output_tokens: 6 },
          }),
          { status: 200 },
        ),
      );
    }
    if (url.includes("generativelanguage.googleapis.com")) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Gemini ok" }] } }],
            usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 7 },
          }),
          { status: 200 },
        ),
      );
    }
    return Promise.resolve(new Response("err", { status: 500 }));
  });
}

afterEach(() => {
  dbHarness.cleanup();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Bilingual offline cleaner & word diff", () => {
  it("computes word diffs and strips AI slop while preserving human markers", () => {
    const diff = computeWordDiff(
      "In today's fast-paced world we build fast tools",
      "We build concrete tools",
    );
    expect(diff.map((s) => s.kind)).toContain("removed");
    expect(diff.map((s) => s.kind)).toContain("added");

    const raw =
      "in today's fast-paced world, let's dive into why i paid $400 for a shitty chair — honestly, 很好用 #growth 🚀";
    const res = cleanRoughNoteToPlainEnglish(raw, { sourceLanguage: "zh-en" });
    expect(res).toMatchObject({ mode: "deterministic_offline", detectedNonAscii: true });
    expect(res.cleanedText).toContain("$400");
    expect(res.cleanedText).not.toContain("#growth");
    expect(res.untranslatedSegments).toContain("很好用");
    expect(res.slopAudit.isSlop).toBe(false);
  });
});

describe("Bilingual cleaner BYOK integration", () => {
  it("uses BYOK LLM when configured and falls back cleanly when unconfigured", async () => {
    const dir = makeTempDir();
    const fallback = await cleanBilingualText(
      { rawText: "i built a tool #coding", provider: "grok" },
      createByokAdapter({ dataDir: dir, env: {} }),
    );
    expect(fallback.mode).toBe("deterministic_offline");

    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ choices: [{ message: { content: "I spent $400 on an ugly chair." } }] }),
          { status: 200 },
        ),
      ),
    );
    const live = await cleanBilingualText(
      { rawText: "花了400美元买椅子", sourceLanguage: "zh", provider: "grok", apiKey: "xai-test" },
      createByokAdapter({ dataDir: dir, env: {}, fetchFn: fetchSpy }),
    );
    expect(live).toMatchObject({ mode: "byok_llm", detectedNonAscii: true });
    expect(live.cleanedText).toContain("$400");
  });
});

describe("BYOK LLM adapter across 4 providers", () => {
  it("routes completions to Grok, OpenAI, Claude, and Gemini", async () => {
    expect(isByokProviderId("grok")).toBe(true);
    expect(Object.keys(BYOK_PROVIDERS)).toStrictEqual(["grok", "claude", "openai", "gemini"]);
    const dir = makeTempDir();
    saveLocalCredentials(
      {
        byok: { grokApiKey: "k-g", claudeApiKey: "k-c", openaiApiKey: "k-o", geminiApiKey: "k-m" },
      },
      { dataDir: dir },
    );
    const adapter = createByokAdapter({ dataDir: dir, env: {}, fetchFn: makeMultiProviderFetch() });
    const msg = [{ role: "user" as const, content: "hi" }];

    expect(await adapter.complete({ provider: "grok", messages: msg })).toMatchObject({
      ok: true,
      content: "OpenAI-compat",
    });
    expect(await adapter.complete({ provider: "openai", messages: msg })).toMatchObject({
      ok: true,
      content: "OpenAI-compat",
    });
    expect(
      await adapter.complete({
        provider: "claude",
        messages: [{ role: "system", content: "Rude" }, ...msg],
      }),
    ).toMatchObject({ ok: true, content: "Claude ok" });
    expect(
      await adapter.complete({
        provider: "gemini",
        messages: [{ role: "system", content: "Rude" }, ...msg],
      }),
    ).toMatchObject({ ok: true, content: "Gemini ok" });
  });
});

describe("BYOK LLM HTTP error & baseUrl SSRF guard", () => {
  it("maps non-2xx responses cleanly and blocks untrusted baseUrl exfiltration", async () => {
    const dir = makeTempDir();
    saveLocalCredentials({ byok: { claudeApiKey: "k-c", openaiApiKey: "k-o" } }, { dataDir: dir });
    const errAdapter = createByokAdapter({
      dataDir: dir,
      env: {},
      fetchFn: () => Promise.resolve(new Response("429", { status: 429 })),
    });
    expect(
      await errAdapter.complete({
        provider: "claude",
        messages: [{ role: "user", content: "hi" }],
      }),
    ).toMatchObject({ ok: false, mode: "http_error", statusCode: 429 });

    const fetchSpy = vi.fn<typeof fetch>(() => {
      throw new Error("Must never send stored API keys to untrusted baseUrl");
    });
    const guardAdapter = createByokAdapter({ dataDir: dir, env: {}, fetchFn: fetchSpy });
    expect(
      await guardAdapter.complete({
        provider: "openai",
        baseUrl: "https://evil.example/v1",
        messages: [{ role: "user", content: "hi" }],
      }),
    ).toMatchObject({ ok: false, mode: "invalid_base_url" });
    expect(fetchSpy).not.toHaveBeenCalled();

    expect(validateByokBaseUrl("openai", "http://api.openai.com/v1").ok).toBe(false);
    expect(validateByokBaseUrl("openai", "https://user:pass@api.openai.com/v1").ok).toBe(false);
    expect(validateByokBaseUrl("openai", "not-a-url").ok).toBe(false);
    expect(validateByokBaseUrl("openai", "https://api.openai.com/v1/")).toStrictEqual({
      ok: true,
      baseUrl: "https://api.openai.com/v1",
    });
  });
});

describe("Ch 6 Life Interview prompt builder", () => {
  it("builds Ch 6 verbatim prompt with all 10 starter questions (text-only)", () => {
    expect(LIFE_INTERVIEW_STARTER_QUESTIONS).toHaveLength(10);
    expect(LIFE_INTERVIEW_VERBATIM_PROMPT).toContain("Don't compliment me.");
    const pack = buildLifeInterviewPrompt({
      topicPillars: ["SQLite"],
      starterQuestionIndex: 2,
      sourceLanguage: "zh-en",
    });
    expect(pack.systemPrompt).toContain("Text-only interview");
    expect(pack.userPrompt).toContain("What does everyone in your job know");
  });
});

describe("Ch 16 4 Verbatim Prompts", () => {
  it("injects real SQLite context into all 4 prompts", () => {
    const handle = dbHarness.createTestDb();
    handle.repos.profile.setTopicPillars([{ slot: 1, label: "Local-first", category: "money" }]);
    handle.repos.vault.createStory({
      title: "SQLite",
      rawNote: "1 file",
      sharpDetail: "Cut AWS bill from $480 to $12/mo",
      onlyIKnowFact: "WAL busy_timeout=5000",
    });
    const post = handle.repos.posts.createScratchPost({ body: "Replaced 6 services with SQLite." });
    handle.repos.posts.publishPost(post.id);
    handle.repos.posts.updatePostMetrics(post.id, {
      views: 4500,
      bookmarks: 90,
      followsAttributed: 14,
    });

    expect(
      buildContextInjectedAiPrompt(handle, "finding_argument", {
        popularPostsAndReplies: ["A vs B"],
      }).promptText,
    ).toContain("five disagreements");
    expect(
      buildContextInjectedAiPrompt(handle, "finding_angle", { popularOpinions: ["Use K8s"] })
        .promptText,
    ).toContain("$480 to $12/mo");
    expect(
      buildContextInjectedAiPrompt(handle, "attacking_hook", { firstLine: "Big news" }).promptText,
    ).toContain("Be rude.");
    expect(buildContextInjectedAiPrompt(handle, "reading_numbers").promptText).toContain(
      "views=4500, bookmarks=90, follows=14",
    );
  });
});

describe("Ch 11 V2 Comment Miner", () => {
  it("mines V2 comments into you_forgot, this_is_wrong, best_story, and question clusters", () => {
    const mined = mineV2Comments(
      [
        { authorHandle: "alice", text: "You forgot Poland!" },
        { authorHandle: "charlie", text: "This is wrong because rent in Zurich is 2x higher." },
        { authorHandle: "dave", text: "My wife laughed at #4, happened to me last year." },
        { authorHandle: "eve", text: "How long did this take?" },
      ],
      "Coffee prices chart",
    );
    expect(mined).toMatchObject({ totalComments: 4, youForgotCount: 1, thisIsWrongCount: 1 });
    expect(mined.clusters.map((c) => c.clusterType)).toStrictEqual([
      "you_forgot",
      "this_is_wrong",
      "best_story",
      "question",
    ]);
  });
});
