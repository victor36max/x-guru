import type {
  BatchOfThirtyCohort,
  BinomialCurvePoint,
  CandidateShapeDefinition,
  DualEngineFunnelReport,
  ExperimentRepairKey,
  ExperimentStatus,
  ExperimentTopicTest,
  InterviewStatus,
  InterviewTurn,
  PostKind,
  PostShape,
  PostStatus,
  RepairDiagnosisResult,
  RepairRowKey,
  RepairTableRow,
  SfGrade,
  StallDiagnosisInput,
  StallDiagnosisResult,
  TopicPillarCategory,
  TopicShapeMatrixResult,
  WinningShapeResult,
} from "@x-guru/core";
import type {
  BilingualCleanResult,
  ContextInjectedPromptPack,
  LifeInterviewPromptPack,
} from "@x-guru/core/ai";

export interface InterviewSessionDto {
  readonly id: string;
  readonly title: string;
  readonly sourceLanguage: string;
  readonly starterQuestionIndex: number | null;
  readonly turnsJson: readonly InterviewTurn[];
  readonly status: InterviewStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface InterviewsResponseDto {
  readonly verbatimPrompt: string;
  readonly starterQuestions: readonly string[];
  readonly sessions: readonly InterviewSessionDto[];
}

export interface CreateInterviewPayload {
  readonly title: string;
  readonly sourceLanguage?: string;
  readonly starterQuestionIndex?: number | null;
}

export interface AppendInterviewTurnPayload {
  readonly role: "interviewer" | "creator";
  readonly rawText: string;
  readonly sharpenedEnglish?: string;
  readonly languageHint?: string;
}

export interface CreateStoryPayload {
  readonly interviewSessionId?: string | null;
  readonly topicPillarId?: string | null;
  readonly title: string;
  readonly rawNote: string;
  readonly sharpDetail: string;
  readonly onlyIKnowFact: string;
}

export interface UpdateStoryPayload {
  readonly topicPillarId?: string | null;
  readonly title?: string;
  readonly rawNote?: string;
  readonly sharpDetail?: string;
  readonly onlyIKnowFact?: string;
}

export interface IntroVersionDto {
  readonly id: string;
  readonly versionNumber: number;
  readonly line1Number: string;
  readonly line2Role: string;
  readonly line3Splinter: string;
  readonly line4Who: string;
  readonly durationSec: number;
  readonly xPostId: string | null;
  readonly views: number;
  readonly replies: number;
  readonly bookmarks: number;
  readonly followsGained: number;
  readonly isPinned: boolean;
  readonly createdAt: string;
}

export interface IntrosResponseDto {
  readonly pinned: IntroVersionDto | null;
  readonly versions: readonly IntroVersionDto[];
}

export interface SetTopicInputDto {
  readonly slot: 1 | 2 | 3;
  readonly label: string;
  readonly category: TopicPillarCategory;
}

export interface PostDto {
  readonly id: string;
  readonly status: PostStatus;
  readonly kind: PostKind;
  readonly shape: PostShape | null;
  readonly topicPillarId: string | null;
  readonly storyId: string | null;
  readonly parentPostId: string | null;
  readonly seriesName: string | null;
  readonly seriesPart: number | null;
  readonly rawDraft: string;
  readonly body: string;
  readonly gatePassed: boolean;
  readonly sfGrade: SfGrade | null;
  readonly sequenceNumber: number | null;
  readonly batchNumber: number | null;
  readonly publishedAt: string | null;
  readonly views: number;
  readonly followerImpressions: number;
  readonly nonFollowerImpressions: number;
  readonly qualifiedImpressions: number;
  readonly profileVisits: number;
  readonly copyLinks: number;
  readonly likes: number;
  readonly replies: number;
  readonly reposts: number;
  readonly quotes: number;
  readonly bookmarks: number;
  readonly followsAttributed: number;
  readonly isResurrectionCandidate: boolean;
  readonly createdAt: string;
}

export interface PostsResponseDto {
  readonly posts: readonly PostDto[];
}

export interface CreatePostPayload {
  readonly kind?: PostKind;
  readonly shape?: PostShape | null;
  readonly topicPillarId?: string | null;
  readonly storyId?: string | null;
  readonly parentPostId?: string | null;
  readonly seriesName?: string | null;
  readonly seriesPart?: number | null;
  readonly rawDraft?: string;
  readonly body: string;
}

export interface MatrixResponseDto {
  readonly topics: readonly string[];
  readonly shapes: readonly CandidateShapeDefinition[];
  readonly matrix: TopicShapeMatrixResult;
  readonly winner: WinningShapeResult;
}

export interface BatchesResponseDto {
  readonly totalPublished: number;
  readonly batches: readonly BatchOfThirtyCohort[];
  readonly hitCurve: readonly BinomialCurvePoint[];
  readonly dualEngine: DualEngineFunnelReport;
}

export interface RepairRowsResponseDto {
  readonly rows: readonly RepairTableRow[];
}

export interface RepairDiagnosePayload {
  readonly medianViews: number;
  readonly previousMedianViews?: number;
  readonly followRate?: number;
  readonly bookmarkToViewRate?: number;
  readonly likesCount?: number;
  readonly repliesCount?: number;
  readonly uniqueRepliersLast10Posts?: number;
  readonly hasSingleHitWithoutRepeatFormat?: boolean;
  readonly hatesOpeningApp?: boolean;
}

export type RepairDiagnoseResponseDto = RepairDiagnosisResult;
export type StallDiagnosisPayload = StallDiagnosisInput;
export type StallDiagnosisResponseDto = StallDiagnosisResult;

export interface ExperimentDto {
  readonly id: string;
  readonly status: ExperimentStatus;
  readonly repairRowKey: ExperimentRepairKey;
  readonly hypothesis: string;
  readonly variableChanged: string;
  readonly lockedShape: PostShape | null;
  readonly topicTestsJson: readonly ExperimentTopicTest[];
  readonly postIdsJson: readonly string[];
  readonly postsCounted: number;
  readonly targetPosts: number;
  readonly beforeMedian: number | null;
  readonly afterMedian: number | null;
  readonly startedAt: string;
  readonly completedAt: string | null;
}

export interface ExperimentsResponseDto {
  readonly active: ExperimentDto | null;
  readonly history: readonly ExperimentDto[];
}

export interface StartExperimentPayload {
  readonly repairRowKey: ExperimentRepairKey;
  readonly hypothesis: string;
  readonly variableChanged: string;
  readonly lockedShape?: PostShape | null;
  readonly targetPosts?: number;
  readonly beforeMedian?: number | null;
}

export interface OffPlatformConversionDto {
  readonly id: string;
  readonly sourcePostId: string | null;
  readonly destinationUrl: string;
  readonly utmCampaign: string | null;
  readonly clicks: number;
  readonly signups: number;
  readonly revenueUsd: number;
  readonly notes: string | null;
  readonly recordedAt: string;
}

export interface ConversionsResponseDto {
  readonly conversions: readonly OffPlatformConversionDto[];
}

export interface LogConversionPayload {
  readonly sourcePostId?: string | null;
  readonly destinationUrl: string;
  readonly utmCampaign?: string | null;
  readonly clicks?: number;
  readonly signups?: number;
  readonly revenueUsd?: number;
  readonly notes?: string | null;
}

export interface ImportPostsResponseDto {
  readonly parsedCount: number;
  readonly importedCount: number;
  readonly updatedCount: number;
  readonly skippedRepliesCount: number;
}

export interface ContextPromptResponseDto {
  readonly pack: ContextInjectedPromptPack;
  readonly completion?: {
    readonly ok: boolean;
    readonly content?: string;
    readonly error?: string;
  };
}

export interface CrmContactDto {
  readonly id: string;
  readonly handle: string;
  readonly interactionsCount: number;
  readonly isMutual: boolean;
}

export interface CrmResponseDto {
  readonly regulars: readonly CrmContactDto[];
  readonly dailyTargets: readonly CrmContactDto[];
}

export type BilingualCleanResponseDto = BilingualCleanResult;
export type LifeInterviewPromptResponseDto = LifeInterviewPromptPack;

export type { RepairRowKey };
