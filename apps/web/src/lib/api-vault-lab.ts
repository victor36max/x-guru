import type {
  AppendInterviewTurnPayload,
  BatchesResponseDto,
  BilingualCleanResponseDto,
  ContextPromptResponseDto,
  ConversionsResponseDto,
  CreateInterviewPayload,
  CreatePostPayload,
  CreateStoryPayload,
  CrmResponseDto,
  ExperimentDto,
  ExperimentsResponseDto,
  ImportPostsResponseDto,
  InterviewSessionDto,
  InterviewsResponseDto,
  IntrosResponseDto,
  LifeInterviewPromptResponseDto,
  LogConversionPayload,
  MatrixResponseDto,
  OffPlatformConversionDto,
  PostDto,
  PostsResponseDto,
  RepairDiagnosePayload,
  RepairDiagnoseResponseDto,
  RepairRowsResponseDto,
  SetTopicInputDto,
  StallDiagnosisPayload,
  StallDiagnosisResponseDto,
  StartExperimentPayload,
  StoryDto,
  TopicPillarDto,
  UpdateStoryPayload,
} from "./api-types";
import { hasAllKeys, requestJson } from "./api-client";

const isInterviewsRes = (v: unknown): v is InterviewsResponseDto =>
  hasAllKeys(v, ["verbatimPrompt", "starterQuestions", "sessions"]);
const isSessionRes = (v: unknown): v is { readonly session: InterviewSessionDto } =>
  hasAllKeys(v, ["session"]);
const isStoryRes = (v: unknown): v is { readonly story: StoryDto } => hasAllKeys(v, ["story"]);
const isDeletedRes = (v: unknown): v is { readonly deleted: boolean; readonly id: string } =>
  hasAllKeys(v, ["deleted", "id"]);
const isIntrosRes = (v: unknown): v is IntrosResponseDto => hasAllKeys(v, ["pinned", "versions"]);
const isTopicsRes = (v: unknown): v is { readonly topics: readonly TopicPillarDto[] } =>
  hasAllKeys(v, ["topics"]);
const isPostsRes = (v: unknown): v is PostsResponseDto => hasAllKeys(v, ["posts"]);
const isPostRes = (v: unknown): v is { readonly post: PostDto } => hasAllKeys(v, ["post"]);
const isMatrixRes = (v: unknown): v is MatrixResponseDto =>
  hasAllKeys(v, ["topics", "shapes", "matrix", "winner"]);
const isBatchesRes = (v: unknown): v is BatchesResponseDto =>
  hasAllKeys(v, ["totalPublished", "batches", "hitCurve", "dualEngine"]);
const isRepairRowsRes = (v: unknown): v is RepairRowsResponseDto => hasAllKeys(v, ["rows"]);
const isRepairDiagRes = (v: unknown): v is RepairDiagnoseResponseDto =>
  hasAllKeys(v, ["matchedRows", "oneVariableRule"]);
const isStallDiagRes = (v: unknown): v is StallDiagnosisResponseDto =>
  hasAllKeys(v, ["state", "lockedShape", "nextAction"]);
const isExperimentsRes = (v: unknown): v is ExperimentsResponseDto =>
  hasAllKeys(v, ["active", "history"]);
const isExperimentRes = (v: unknown): v is { readonly experiment: ExperimentDto } =>
  hasAllKeys(v, ["experiment"]);
const isConversionsRes = (v: unknown): v is ConversionsResponseDto =>
  hasAllKeys(v, ["conversions"]);
const isConversionRes = (v: unknown): v is { readonly conversion: OffPlatformConversionDto } =>
  hasAllKeys(v, ["conversion"]);
const isImportPostsRes = (v: unknown): v is ImportPostsResponseDto =>
  hasAllKeys(v, ["parsedCount", "importedCount"]);
const isBilingualRes = (v: unknown): v is BilingualCleanResponseDto =>
  hasAllKeys(v, ["rawText", "cleanedText", "wordDiff"]);
const isLifePromptRes = (v: unknown): v is LifeInterviewPromptResponseDto =>
  hasAllKeys(v, ["verbatimPrompt", "systemPrompt", "userPrompt"]);
const isContextPromptRes = (v: unknown): v is ContextPromptResponseDto => hasAllKeys(v, ["pack"]);
const isCrmRes = (v: unknown): v is CrmResponseDto => hasAllKeys(v, ["regulars", "dailyTargets"]);

export function fetchInterviews(): Promise<InterviewsResponseDto> {
  return requestJson("/api/vault/interviews", isInterviewsRes);
}

export function createInterviewSession(
  payload: CreateInterviewPayload,
): Promise<{ readonly session: InterviewSessionDto }> {
  return requestJson("/api/vault/interviews", isSessionRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function appendInterviewTurn(
  sessionId: string,
  payload: AppendInterviewTurnPayload,
): Promise<{ readonly session: InterviewSessionDto }> {
  return requestJson(`/api/vault/interviews/${encodeURIComponent(sessionId)}/turns`, isSessionRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function completeInterviewSession(
  sessionId: string,
): Promise<{ readonly session: InterviewSessionDto }> {
  return requestJson(
    `/api/vault/interviews/${encodeURIComponent(sessionId)}/complete`,
    isSessionRes,
    { method: "POST" },
  );
}

export function createStory(payload: CreateStoryPayload): Promise<{ readonly story: StoryDto }> {
  return requestJson("/api/vault/stories", isStoryRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateStory(
  id: string,
  payload: UpdateStoryPayload,
): Promise<{ readonly story: StoryDto }> {
  return requestJson(`/api/vault/stories/${encodeURIComponent(id)}`, isStoryRes, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteStory(
  id: string,
): Promise<{ readonly deleted: boolean; readonly id: string }> {
  return requestJson(`/api/vault/stories/${encodeURIComponent(id)}`, isDeletedRes, {
    method: "DELETE",
  });
}

export function fetchIntros(): Promise<IntrosResponseDto> {
  return requestJson("/api/vault/intros", isIntrosRes);
}

export function saveTopicPillars(
  topics: readonly SetTopicInputDto[],
): Promise<{ readonly topics: readonly TopicPillarDto[] }> {
  return requestJson("/api/profile/topics", isTopicsRes, {
    method: "PUT",
    body: JSON.stringify({ topics }),
  });
}

export function fetchPublishedPosts(): Promise<PostsResponseDto> {
  return requestJson("/api/posts?status=published", isPostsRes);
}

export function fetchResurrectionCandidates(): Promise<PostsResponseDto> {
  return requestJson("/api/posts/resurrection", isPostsRes);
}

export function createScratchPost(payload: CreatePostPayload): Promise<{ readonly post: PostDto }> {
  return requestJson("/api/posts", isPostRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchTopicShapeMatrix(daysTesting = 0): Promise<MatrixResponseDto> {
  return requestJson(
    `/api/lab/matrix?daysTesting=${encodeURIComponent(String(daysTesting))}`,
    isMatrixRes,
  );
}

export function fetchLabBatches(): Promise<BatchesResponseDto> {
  return requestJson("/api/lab/batches", isBatchesRes);
}

export function fetchRepairRows(): Promise<RepairRowsResponseDto> {
  return requestJson("/api/lab/repair", isRepairRowsRes);
}

export function diagnoseRepair(payload: RepairDiagnosePayload): Promise<RepairDiagnoseResponseDto> {
  return requestJson("/api/lab/repair/diagnose", isRepairDiagRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function runStallDiagnosis(
  payload: StallDiagnosisPayload,
): Promise<StallDiagnosisResponseDto> {
  return requestJson("/api/lab/stall-diagnosis", isStallDiagRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchExperiments(): Promise<ExperimentsResponseDto> {
  return requestJson("/api/lab/experiments", isExperimentsRes);
}

export function startExperiment(
  payload: StartExperimentPayload,
): Promise<{ readonly experiment: ExperimentDto }> {
  return requestJson("/api/lab/experiments", isExperimentRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function recordExperimentPost(
  experimentId: string,
  postId: string,
): Promise<{ readonly experiment: ExperimentDto }> {
  return requestJson(
    `/api/lab/experiments/${encodeURIComponent(experimentId)}/posts`,
    isExperimentRes,
    { method: "POST", body: JSON.stringify({ postId }) },
  );
}

export function completeExperiment(
  experimentId: string,
  afterMedian: number | null,
): Promise<{ readonly experiment: ExperimentDto }> {
  return requestJson(
    `/api/lab/experiments/${encodeURIComponent(experimentId)}/complete`,
    isExperimentRes,
    { method: "POST", body: JSON.stringify({ afterMedian }) },
  );
}

export function abortExperiment(
  experimentId: string,
): Promise<{ readonly experiment: ExperimentDto }> {
  return requestJson(
    `/api/lab/experiments/${encodeURIComponent(experimentId)}/abort`,
    isExperimentRes,
    { method: "POST" },
  );
}

export function fetchConversions(): Promise<ConversionsResponseDto> {
  return requestJson("/api/lab/conversions", isConversionsRes);
}

export function logConversion(
  payload: LogConversionPayload,
): Promise<{ readonly conversion: OffPlatformConversionDto }> {
  return requestJson("/api/lab/conversions", isConversionRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function importXAnalyticsCsv(csvText: string): Promise<ImportPostsResponseDto> {
  return requestJson("/api/xapi/import/csv", isImportPostsRes, {
    method: "POST",
    body: JSON.stringify({ csvText }),
  });
}

export function cleanBilingualNote(payload: {
  readonly rawText: string;
  readonly sourceLanguage?: string;
}): Promise<BilingualCleanResponseDto> {
  return requestJson("/api/studio/bilingual/clean", isBilingualRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function buildLifeInterviewContextPrompt(payload: {
  readonly starterQuestionIndex?: number;
  readonly sourceLanguage?: string;
}): Promise<LifeInterviewPromptResponseDto> {
  return requestJson("/api/studio/prompts/life_interview", isLifePromptRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function runReadingNumbersPrompt(payload: {
  readonly maxPosts?: number;
  readonly executeWithByok?: boolean;
}): Promise<ContextPromptResponseDto> {
  return requestJson("/api/studio/prompts/reading_numbers", isContextPromptRes, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCrmSummary(): Promise<CrmResponseDto> {
  return requestJson("/api/radar/crm", isCrmRes);
}
