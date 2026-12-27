import type { AskAgentRequest } from "./ask-agent-context";

export function buildStudioHeaderPrompt(
  activeTab: string,
  postId: string | null,
  draftBody: string,
): AskAgentRequest {
  const draftText = draftBody.trim();
  return {
    skillId: "xguru-hook-lab",
    autoSend: draftText.length > 0,
    context: {
      workspace: "studio",
      tab: activeTab,
      postId: postId ?? undefined,
      draftText: draftText.length > 0 ? draftText : undefined,
    },
    prompt:
      draftText.length > 0
        ? `Review my current Studio draft (tab: ${activeTab}) against Ch 8 Hook Lab and Ch 16 rules. Critique Line 1 bluntly and stage sharper options in Studio via xguru_ui_stage_studio.`
        : "Help me sharpen my next X post in Studio using Ch 8 Hook Lab, my Story Bank, and Ch 16 prompts.",
  };
}

export function buildStrangerFixPrompt(
  body: string,
  grade: string,
  violations: string,
): AskAgentRequest {
  return {
    skillId: "xguru-stranger-auditor",
    sessionTitle: "Fix Stranger Linter Violations",
    context: {
      workspace: "studio",
      tab: "composer",
      draftText: body,
      extra: { grade, violations },
    },
    prompt: `My Studio draft failed the Ch 1 Stranger / Insider Opener linter (${violations || "F · Insider"}). Rewrite Line 1 and the opening so a tired stranger immediately understands it, then stage the best editable rewrite in Studio via xguru_ui_stage_studio.`,
  };
}

export function buildChairFixPrompt(
  body: string,
  firstPersonCount: number,
  secondPersonCount: number,
  suggestions: readonly string[],
): AskAgentRequest {
  return {
    skillId: "xguru-argument-angle",
    sessionTitle: "Fix Turn-the-Chair Violations",
    context: {
      workspace: "studio",
      tab: "composer",
      draftText: body,
      extra: { firstPersonCount, secondPersonCount, suggestions },
    },
    prompt: [
      "My Studio draft triggered the Ch 7 Turn-the-Chair linter (too much I/My framing instead of reader-centered You/Your).",
      `Findings: ${suggestions.join("; ")}`,
      "Propose 3 sharp reader-centered rewrites without AI slop, and stage the strongest editable version into Studio Composer via xguru_ui_stage_studio.",
    ].join("\n"),
  };
}

export function buildAiSlopFixPrompt(
  body: string,
  severity: "clean" | "suspect" | "slop",
  score: number,
  findings: readonly string[],
): AskAgentRequest {
  return {
    skillId: "xguru-human-editor",
    sessionTitle: "Fix AI-Slop Violations",
    context: {
      workspace: "studio",
      tab: "composer",
      draftText: body,
      extra: { severity, score, findings },
    },
    prompt: [
      `My Studio draft triggered the Ch 9 / Ch 16 AI-Slop Detector (severity: ${severity}, score: ${String(score)}/100).`,
      `Findings: ${findings.join("; ")}`,
      "Rewrite this draft in plain, concrete human English (zero AI-slop phrases, zero contrast clichés, zero emoji spam, preserve concrete facts), and stage the cleaned editable rewrite into Studio Composer via xguru_ui_stage_studio.",
    ].join("\n"),
  };
}

export function buildBilingualAgentPrompt(
  rawText: string,
  sourceLanguage: string,
): AskAgentRequest {
  return {
    skillId: "xguru-human-editor",
    sessionTitle: "Plain Human English Coaching",
    context: {
      workspace: "studio",
      tab: "list_cleaner",
      draftText: rawText,
      extra: { sourceLanguage },
    },
    prompt: `Polish this rough/bilingual note (${sourceLanguage}) into plain, blunt human English following Ch 9 rules (zero hashtags, zero AI slop, preserve concrete numbers and lived voice), then stage the editable result in Studio Composer via xguru_ui_stage_studio:\n\n${rawText}`,
  };
}

export function buildV2AgentPrompt(params: {
  readonly postId?: string;
  readonly v1Body: string;
  readonly conversationId: string | null;
  readonly commentsRaw: string;
}): AskAgentRequest {
  const replySource =
    params.conversationId === null
      ? "Use any pasted replies in context (or ask for the V1 conversation ID if needed)."
      : `Pull live replies using xguru_x_get_post_replies for conversationId "${params.conversationId}".`;
  return {
    skillId: "xguru-v2-miner",
    sessionTitle: "V2 Breakout Comment Mining",
    context: {
      workspace: "studio",
      tab: "v2_studio",
      postId: params.postId,
      draftText: params.v1Body,
      extra: {
        conversationId: params.conversationId,
        pastedReplies: params.commentsRaw.trim() || undefined,
      },
    },
    prompt: [
      "Run the Ch 11 V2 Same-Day breakout protocol on my V1 post.",
      replySource,
      'Cluster every "you forgot" gap and "this is wrong because" objection with xguru_v2_mine, then stage an editable V2 draft into Studio Composer via xguru_ui_stage_studio.',
    ].join("\n"),
  };
}

export function buildMultiplierAgentPrompt(params: {
  readonly postId?: string;
  readonly title: string;
  readonly coreIdea: string;
  readonly currentPerson: string;
  readonly currentShape: string;
  readonly bestComment: string;
  readonly conversationId: string | null;
}): AskAgentRequest {
  const replyStep =
    params.conversationId === null
      ? "Use my pasted disagreement comment or Story Bank context to sharpen Pivot #5."
      : `Fetch real replies first using xguru_x_get_post_replies for conversationId "${params.conversationId}".`;
  return {
    skillId: "xguru-argument-angle",
    sessionTitle: "1-to-5 Idea Multiplier",
    context: {
      workspace: "studio",
      tab: "multiplier",
      postId: params.postId,
      draftText: params.coreIdea,
      extra: {
        title: params.title,
        currentPerson: params.currentPerson,
        currentShape: params.currentShape,
        bestComment: params.bestComment.trim() || undefined,
        conversationId: params.conversationId,
      },
    },
    prompt: [
      `Multiply this idea into 5 Ch 12 angles ("${params.title}"): Change person, Change shape, Change side, Change size, Answer best comment.`,
      replyStep,
      "Run xguru_multiply_idea and stage the strongest derivative angle into Studio Composer via xguru_ui_stage_studio.",
    ].join("\n"),
  };
}

export function buildStorySeriesAgentPrompt(params: {
  readonly storyId: string | null;
  readonly seriesTemplate: string;
  readonly draftText: string;
  readonly activeStep: number;
}): AskAgentRequest {
  return {
    skillId: "xguru-hook-lab",
    sessionTitle: "Story-to-Series Coaching",
    context: {
      workspace: "studio",
      tab: "story_series",
      draftText: params.draftText,
      extra: {
        storyId: params.storyId,
        seriesTemplate: params.seriesTemplate,
        activeStep: params.activeStep,
      },
    },
    prompt: [
      "Walk my Story Bank entry through the Ch 10 9-step Story-to-Series arc conversationally.",
      "Read my stories with xguru_stories if needed, build 5 candidate hooks (Ch 8), name a Tuesday-potato repeatable series template, and stage the Episode 1 draft into Studio Composer via xguru_ui_stage_studio.",
    ].join("\n"),
  };
}

export function buildFieldGuideSlideAgentPrompt(params: {
  readonly title: string;
  readonly variant: "cover" | "rule";
  readonly aspectRatio: "1:1" | "4:5";
  readonly eyebrow: string;
  readonly slideNumber: number;
  readonly totalSlides: number;
  readonly watermarkHandle: string;
  readonly postId: string | null;
}): AskAgentRequest {
  const dims = params.aspectRatio === "4:5" ? "1,600×2,000px (4:5)" : "2,000×2,000px (1:1)";
  return {
    skillId: "xguru-chart-builder",
    sessionTitle: "Draft Field Guide Carousel Slide",
    context: {
      workspace: "studio",
      tab: "visual_canvas",
      postId: params.postId ?? undefined,
      extra: {
        templateKind: "field_guide_slide",
        variant: params.variant,
        aspectRatio: params.aspectRatio,
        eyebrow: params.eyebrow,
        slideNumber: params.slideNumber,
        totalSlides: params.totalSlides,
        watermarkHandle: params.watermarkHandle,
        title: params.title,
      },
    },
    prompt: [
      `Draft a crisp editorial Field Guide ${params.variant} slide (slide ${String(params.slideNumber)} of ${String(params.totalSlides)}, ${dims}) for "${params.title}" watermarked ${params.watermarkHandle}.`,
      'Use kind: "field_guide_slide" with concrete numbers, an accented italic phrase, a clean schematic visual block, "The mistake" vs "The data", and a 3-step "THE FIX" strip (or a 3-4 step pipeline + INSIDE TOC for a cover slide).',
      "Render the deterministic PNG into charts/ with xguru_chart_render (saveAsset: true), then stage the saved asset directly into Studio Visual Canvas via xguru_ui_stage_studio (target: 'chart', chartAssetId: savedAsset.id).",
    ].join("\n"),
  };
}

export {
  buildAuditionHudAgentPrompt,
  buildBatchRetroAgentPrompt,
  buildCalibrationAuditAgentPrompt,
  buildDiscoverTopicsAgentPrompt,
  buildLabDiagnoseAgentPrompt,
  buildMovingTrainsAgentPrompt,
  buildProfileAuditAgentPrompt,
  buildQuestSpotlightAgentPrompt,
  buildQuoteCoachAgentPrompt,
  buildResurrectionHookPrompt,
  buildSyncTriageAgentPrompt,
  buildTopBookmarksFollowupPrompt,
} from "./ask-agent-workspace-prompts";
