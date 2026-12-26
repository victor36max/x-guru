import {
  CANDIDATE_SHAPES,
  REPAIR_TABLE_ROWS,
  analyzeDualEngineFunnel,
  bucketPostsIntoBatches,
  buildTopicShapeMatrix,
  detectWinningShape,
  generateBinomialHitCurve,
} from "@x-guru/core";
import type {
  AccountProfileDto,
  BatchesResponseDto,
  ConversionsResponseDto,
  ExperimentDto,
  HealthHistoryResponseDto,
  InterviewSessionDto,
  IntroVersionDto,
  MatrixResponseDto,
  StoryDto,
  TopicPillarDto,
  VaultLabPostDto,
} from "../lib";

export const SAMPLE_TOPICS: readonly TopicPillarDto[] = [
  { id: "tp-1", slot: 1, label: "Local-first software", category: "money", isActive: true },
  { id: "tp-2", slot: 2, label: "Clear writing craft", category: "love", isActive: true },
  { id: "tp-3", slot: 3, label: "Anti-slop human voice", category: "arguing", isActive: true },
];

export function makeSampleStory(overrides: Partial<StoryDto> = {}): StoryDto {
  return {
    id: "story-1",
    topicPillarId: "tp-1",
    interviewSessionId: null,
    title: "Paid $4,200 for a landing page nobody read",
    rawNote: "spent 4200 on agency page in 2024, got zero signups",
    sharpDetail: "Paid $4,200 for an agency landing page in March 2024 and got 0 signups.",
    onlyIKnowFact: "Invoice #1042 cleared on a Tuesday while our signup count stayed at 0.",
    usedCount: 2,
    createdAt: "2026-12-20T09:00:00.000Z",
    ...overrides,
  };
}

export function makeSampleIntro(overrides: Partial<IntroVersionDto> = {}): IntroVersionDto {
  return {
    id: "intro-1",
    versionNumber: 1,
    line1Number: "12 years shipping local-first developer tools.",
    line2Role: "Founder & solo engineer building X-Guru.",
    line3Splinter: "Burned $4,200 on an agency page that converted 0 visitors.",
    line4Who: "Follow if you build tools and want real numbers, not hype.",
    durationSec: 420,
    xPostId: null,
    views: 4_000,
    replies: 24,
    bookmarks: 32,
    followsGained: 38,
    isPinned: true,
    createdAt: "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

export function makeSamplePost(overrides: Partial<VaultLabPostDto> = {}): VaultLabPostDto {
  return {
    id: "post-1",
    status: "published",
    kind: "original",
    shape: "list",
    topicPillarId: "tp-1",
    storyId: null,
    parentPostId: null,
    seriesName: null,
    seriesPart: null,
    rawDraft: "",
    body: "5 real numbers from our first 30 days offline.\nEvery number came from SQLite.",
    gatePassed: true,
    sfGrade: "S",
    sequenceNumber: 1,
    batchNumber: 1,
    publishedAt: "2026-12-10T10:00:00.000Z",
    views: 1_200,
    followerImpressions: 400,
    nonFollowerImpressions: 800,
    qualifiedImpressions: 500,
    profileVisits: 18,
    copyLinks: 5,
    likes: 34,
    replies: 9,
    reposts: 4,
    quotes: 3,
    bookmarks: 22,
    followsAttributed: 6,
    isResurrectionCandidate: true,
    createdAt: "2026-12-10T09:30:00.000Z",
    ...overrides,
  };
}

export function makeSampleInterview(
  overrides: Partial<InterviewSessionDto> = {},
): InterviewSessionDto {
  return {
    id: "iv-1",
    title: "Founder Origin Interview",
    sourceLanguage: "mixed",
    starterQuestionIndex: 1,
    turnsJson: [
      {
        id: "turn-1",
        role: "interviewer",
        rawText: "Tell me about a time you spent money on something that totally flopped.",
        createdAt: "2026-12-24T10:00:00.000Z",
      },
      {
        id: "turn-2",
        role: "creator",
        rawText: "I spent $4,200 on a redesign that got zero signups.",
        sharpenedEnglish: "Spent $4,200 on a redesign. Got zero signups.",
        createdAt: "2026-12-24T10:03:00.000Z",
      },
    ],
    status: "in_progress",
    createdAt: "2026-12-24T10:00:00.000Z",
    updatedAt: "2026-12-24T10:03:00.000Z",
    ...overrides,
  };
}

export function makeSampleMatrix(withWinner = false): MatrixResponseDto {
  const topics = SAMPLE_TOPICS.map((t) => t.label);
  const posts = withWinner
    ? [
        { id: "m1", topic: topics[0] ?? "T1", shape: "list", views: 45_000 },
        { id: "m2", topic: topics[1] ?? "T2", shape: "list", views: 32_000 },
        { id: "m3", topic: topics[2] ?? "T3", shape: "list", views: 29_000 },
        { id: "m4", topic: topics[0] ?? "T1", shape: "story", views: 12_000 },
        { id: "m5", topic: topics[1] ?? "T2", shape: "chart", views: 9_000 },
      ]
    : [
        { id: "m1", topic: topics[0] ?? "T1", shape: "list", views: 800 },
        { id: "m2", topic: topics[1] ?? "T2", shape: "story", views: 600 },
      ];
  return {
    topics,
    shapes: CANDIDATE_SHAPES,
    matrix: buildTopicShapeMatrix(topics, posts),
    winner: detectWinningShape(posts, { daysTesting: withWinner ? 14 : 7 }),
  };
}

export function makeSampleDualEngine() {
  return analyzeDualEngineFunnel([
    { id: "p1", kind: "original", views: 50_000, followsGained: 20 },
    { id: "p2", kind: "intro", views: 4_000, followsGained: 40 },
  ]);
}

export function makeSampleBatches(): BatchesResponseDto {
  const samplePosts = [240, 310, 480, 920, 4200, 180, 510].map((views, idx) => ({
    id: `bp-${String(idx + 1)}`,
    sequenceNumber: idx + 1,
    views,
  }));
  return {
    totalPublished: samplePosts.length,
    batches: bucketPostsIntoBatches(samplePosts),
    hitCurve: generateBinomialHitCurve(),
    dualEngine: makeSampleDualEngine(),
  };
}

export function makeSampleHealthHistory(
  planTier: AccountProfileDto["planTier"] = "premium_plus",
): HealthHistoryResponseDto {
  const latest = {
    id: "health-1",
    auditDate: "2026-12-25",
    planTier,
    hasLabelsOrNotices: false,
    firstFailingStep: "healthy",
    medianViewsPerPost: 1_400,
    engagementRatePct: 1.4,
    nonFollowerRepliesPresent: true,
    profileVisitsWeekly: 85,
    profileVisitsGrowing: true,
    newFollowersWeekly: 18,
    followersRisingWeekly: true,
    shadowbanStepsJson: {
      postLabelsClean: true,
      loginNoticesClean: true,
      searchLatestVisible: true,
      suggestionVisible: true,
      replyVisibilityOk: true,
      nonFollowerImpressionsHealthy: true,
      flaggedTriggers: [],
    },
    creatorStudioJson: {
      activePaidPlan: planTier !== "free",
      verifiedFollowersCount: 120,
      verifiedHomeImpressions90d: 120_000,
      ageAndCountryEligible: true,
      identityVerified: true,
      payoutAccountConnected: false,
      applicationStatus: "not_applied" as const,
      payouts: [],
    },
    createdAt: "2026-12-25T10:00:00.000Z",
  };
  return { latest, history: [latest] };
}

export function makeSampleExperiment(overrides: Partial<ExperimentDto> = {}): ExperimentDto {
  return {
    id: "exp-1",
    status: "active",
    repairRowKey: "under_200_views",
    hypothesis: "Clear 200-view audition door across next 10 posts",
    variableChanged: "Less polishing, more replies and quotes",
    lockedShape: "list",
    topicTestsJson: [],
    postIdsJson: ["p-1", "p-2", "p-3"],
    postsCounted: 3,
    targetPosts: 10,
    beforeMedian: 140,
    afterMedian: null,
    startedAt: "2026-12-20T00:00:00.000Z",
    completedAt: null,
    ...overrides,
  };
}

export function makeSampleConversions(): ConversionsResponseDto {
  return {
    conversions: [
      {
        id: "conv-1",
        sourcePostId: null,
        destinationUrl: "https://example.com/kit",
        utmCampaign: "pinned-intro-dec",
        clicks: 64,
        signups: 12,
        revenueUsd: 147,
        notes: "Pinned intro reply link",
        recordedAt: "2026-12-24T12:00:00.000Z",
      },
    ],
  };
}

export const SAMPLE_REPAIR_ROWS = REPAIR_TABLE_ROWS;
