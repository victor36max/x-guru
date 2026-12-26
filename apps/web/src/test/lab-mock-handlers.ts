import {
  LIFE_INTERVIEW_PROMPT,
  LIFE_INTERVIEW_STARTER_QUESTIONS,
  diagnoseRepairRows,
  evaluateFiveNumberHealth,
  evaluateStallDiagnosis,
} from "@x-guru/core";
import type { ExperimentDto, HealthHistoryResponseDto, OffPlatformConversionDto } from "../lib";
import { mergeMockHealthAudit } from "./lab-health-mock";
import { jsonResponse, type makeProfileResponse } from "./test-helpers";
import { makeSampleExperiment } from "./vault-lab-fixtures";

export interface LabMockSlice {
  profileResp: ReturnType<typeof makeProfileResponse>;
  activeExperiment: ExperimentDto | null;
  conversions: OffPlatformConversionDto[];
  healthHistory: HealthHistoryResponseDto;
}

function buildRepairDiagnosisResponse(body: Record<string, unknown>): Response {
  const med = typeof body["medianViews"] === "number" ? body["medianViews"] : 150;
  return jsonResponse(
    diagnoseRepairRows({
      medianViews: med,
      previousMedianViews:
        typeof body["previousMedianViews"] === "number" ? body["previousMedianViews"] : undefined,
      followRate: typeof body["followRate"] === "number" ? body["followRate"] : undefined,
      bookmarkToViewRate:
        typeof body["bookmarkToViewRate"] === "number" ? body["bookmarkToViewRate"] : undefined,
      likesCount: typeof body["likesCount"] === "number" ? body["likesCount"] : undefined,
      repliesCount: typeof body["repliesCount"] === "number" ? body["repliesCount"] : undefined,
      uniqueRepliersLast10Posts:
        typeof body["uniqueRepliersLast10Posts"] === "number"
          ? body["uniqueRepliersLast10Posts"]
          : undefined,
      hasSingleHitWithoutRepeatFormat: body["hasSingleHitWithoutRepeatFormat"] === true,
      hatesOpeningApp: body["hatesOpeningApp"] === true,
    }),
  );
}

export function handleLabDiagnosticMutations(
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/xapi/import/csv") && method === "POST") {
    return jsonResponse(
      { parsedCount: 5, importedCount: 4, updatedCount: 1, skippedRepliesCount: 1 },
      201,
    );
  }
  if (url.includes("/api/lab/stall-diagnosis") && method === "POST") {
    return jsonResponse(
      evaluateStallDiagnosis({
        lockedShape: typeof body["lockedShape"] === "string" ? body["lockedShape"] : "list",
        daysSinceStallDetected:
          typeof body["daysSinceStallDetected"] === "number" ? body["daysSinceStallDetected"] : 10,
        previousTwoWeekImpressions:
          typeof body["previousTwoWeekImpressions"] === "number"
            ? body["previousTwoWeekImpressions"]
            : 200_000,
        previousTwoWeekFollows:
          typeof body["previousTwoWeekFollows"] === "number" ? body["previousTwoWeekFollows"] : 260,
        currentTwoWeekImpressions:
          typeof body["currentTwoWeekImpressions"] === "number"
            ? body["currentTwoWeekImpressions"]
            : 200_000,
        currentTwoWeekFollows:
          typeof body["currentTwoWeekFollows"] === "number" ? body["currentTwoWeekFollows"] : 110,
        newTopicTests: Array.isArray(body["newTopicTests"]) ? body["newTopicTests"] : [],
        viewsStalled: body["viewsStalled"] === true,
      }),
    );
  }
  if (url.includes("/api/lab/repair/diagnose") && method === "POST") {
    return buildRepairDiagnosisResponse(body);
  }
  return null;
}

export function handleExperimentMutations(
  state: LabMockSlice,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (
    url.includes("/api/lab/experiments/") &&
    url.endsWith("/posts") &&
    method === "POST" &&
    state.activeExperiment !== null
  ) {
    state.activeExperiment = {
      ...state.activeExperiment,
      postsCounted: state.activeExperiment.postsCounted + 1,
    };
    return jsonResponse({ experiment: state.activeExperiment });
  }
  if (url.includes("/api/lab/experiments/") && url.endsWith("/complete") && method === "POST") {
    const done: ExperimentDto = {
      ...(state.activeExperiment ?? makeSampleExperiment()),
      status: "completed",
    };
    state.activeExperiment = null;
    return jsonResponse({ experiment: done });
  }
  if (url.includes("/api/lab/experiments/") && url.endsWith("/abort") && method === "POST") {
    const aborted: ExperimentDto = {
      ...(state.activeExperiment ?? makeSampleExperiment()),
      status: "aborted",
    };
    state.activeExperiment = null;
    return jsonResponse({ experiment: aborted });
  }
  if (url.includes("/api/lab/experiments") && method === "POST") {
    state.activeExperiment = makeSampleExperiment({
      postsCounted: 0,
      hypothesis: typeof body["hypothesis"] === "string" ? body["hypothesis"] : "Test hypothesis",
      variableChanged:
        typeof body["variableChanged"] === "string" ? body["variableChanged"] : "Single var",
    });
    return jsonResponse({ experiment: state.activeExperiment }, 201);
  }
  return null;
}

export function handleHealthAndConversionMutations(
  state: LabMockSlice,
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/lab/health") && method === "POST") {
    const saved = mergeMockHealthAudit(state, body);
    state.healthHistory = { latest: saved, history: [saved, ...state.healthHistory.history] };
    const healthReport = evaluateFiveNumberHealth({
      planTier: state.profileResp.profile.planTier,
      hasPostLabels: false,
      hasAccountNotices: false,
      medianViewsPerPost: saved.medianViewsPerPost,
      engagementRate: 0.014,
      receivingNonFollowerReplies: true,
      currentWeekProfileVisits: 85,
      previousWeekProfileVisits: 70,
      currentWeekNewFollowers: 18,
      previousWeekNewFollowers: 12,
    });
    return jsonResponse({ audit: saved, healthReport }, 201);
  }
  if (url.includes("/api/lab/conversions") && method === "POST") {
    const conv: OffPlatformConversionDto = {
      id: `conv-${String(state.conversions.length + 1)}`,
      sourcePostId: null,
      destinationUrl:
        typeof body["destinationUrl"] === "string" ? body["destinationUrl"] : "https://example.com",
      utmCampaign: typeof body["utmCampaign"] === "string" ? body["utmCampaign"] : null,
      clicks: typeof body["clicks"] === "number" ? body["clicks"] : 0,
      signups: typeof body["signups"] === "number" ? body["signups"] : 0,
      revenueUsd: typeof body["revenueUsd"] === "number" ? body["revenueUsd"] : 0,
      notes: typeof body["notes"] === "string" ? body["notes"] : null,
      recordedAt: "2026-12-26T12:00:00.000Z",
    };
    state.conversions = [conv, ...state.conversions];
    return jsonResponse({ conversion: conv }, 201);
  }
  return null;
}

export function handlePromptAndCleanerMutations(
  url: string,
  method: string,
  body: Record<string, unknown>,
): Response | null {
  if (url.includes("/api/studio/bilingual/clean") && method === "POST") {
    const raw = typeof body["rawText"] === "string" ? body["rawText"] : "";
    return jsonResponse({
      rawText: raw,
      cleanedText: `Sharpened: ${raw}`,
      changesCount: 2,
      wordDiff: [
        { kind: "removed", text: "wasting" },
        { kind: "added", text: "burning" },
        { kind: "equal", text: "3 weekends" },
      ],
    });
  }
  if (url.includes("/api/studio/prompts/life_interview") && method === "POST") {
    return jsonResponse({
      verbatimPrompt: LIFE_INTERVIEW_PROMPT,
      starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
      systemPrompt: "Anti-sycophancy interviewer system prompt",
      userPrompt: "Interview me one question at a time.",
    });
  }
  if (url.includes("/api/studio/prompts/reading_numbers") && method === "POST") {
    return jsonResponse({
      pack: {
        promptId: "reading_numbers",
        title: "Reading Your Numbers",
        promptText: "Here are my last 30 posts from SQLite. Tell me the top 5 outliers.",
      },
    });
  }
  return null;
}
