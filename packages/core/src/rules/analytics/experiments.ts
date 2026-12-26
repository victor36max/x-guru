import { calculateMedian } from "./power-law.js";
import { getRepairRow, type RepairRowKey, type RepairTableRow } from "./repair.js";

export const EXPERIMENT_REQUIRED_POSTS = 10;

export interface ExperimentPostSample {
  readonly postId: string;
  readonly views: number;
  readonly loggedAtMs: number;
}

export type ExperimentStatus = "active" | "completed" | "aborted";
export type ExperimentVerdict = "in_progress" | "improved" | "flat" | "regressed" | "aborted";

export interface SingleVariableExperiment {
  readonly id: string;
  readonly repairRowKey: RepairRowKey;
  readonly variableChanged: string;
  readonly hypothesis: string;
  readonly beforeMedianViews: number;
  readonly startedAtMs: number;
  readonly completedAtMs: number | undefined;
  readonly abortReason: string | undefined;
  readonly posts: readonly ExperimentPostSample[];
  readonly status: ExperimentStatus;
}

export interface ExperimentSummary {
  readonly id: string;
  readonly status: ExperimentStatus;
  readonly postsLogged: number;
  readonly postsRemaining: number;
  readonly beforeMedianViews: number;
  readonly currentMedianViews: number;
  readonly medianDelta: number;
  readonly medianChangePercent: number | undefined;
  readonly verdict: ExperimentVerdict;
  readonly repairRow: RepairTableRow;
}

export function startSingleVariableExperiment(
  params: {
    readonly id: string;
    readonly repairRowKey: RepairRowKey;
    readonly variableChanged: string;
    readonly hypothesis: string;
    readonly beforeMedianViews: number;
    readonly startedAtMs: number;
  },
  existingActiveExperiment?: SingleVariableExperiment,
): SingleVariableExperiment {
  if (existingActiveExperiment !== undefined && existingActiveExperiment.status === "active") {
    throw new Error(
      `Cannot start a new experiment while "${existingActiveExperiment.id}" is still active (change only one variable at a time).`,
    );
  }
  if (params.variableChanged.trim().length === 0) {
    throw new Error("variableChanged must be a non-empty description of the single change.");
  }

  return {
    id: params.id,
    repairRowKey: params.repairRowKey,
    variableChanged: params.variableChanged.trim(),
    hypothesis: params.hypothesis.trim(),
    beforeMedianViews: params.beforeMedianViews,
    startedAtMs: params.startedAtMs,
    completedAtMs: undefined,
    abortReason: undefined,
    posts: [],
    status: "active",
  };
}

export function recordExperimentPost(
  experiment: SingleVariableExperiment,
  sample: ExperimentPostSample,
): SingleVariableExperiment {
  if (experiment.status !== "active") {
    throw new Error(`Cannot log a post on a ${experiment.status} experiment.`);
  }
  if (experiment.posts.some((existing) => existing.postId === sample.postId)) {
    throw new Error(`Post "${sample.postId}" is already recorded in this experiment.`);
  }

  const nextPosts = [...experiment.posts, sample];
  const isCompleted = nextPosts.length >= EXPERIMENT_REQUIRED_POSTS;

  return {
    ...experiment,
    posts: nextPosts,
    status: isCompleted ? "completed" : "active",
    completedAtMs: isCompleted ? sample.loggedAtMs : undefined,
  };
}

export function abortSingleVariableExperiment(
  experiment: SingleVariableExperiment,
  reason: string,
  abortedAtMs: number,
): SingleVariableExperiment {
  if (experiment.status !== "active") {
    throw new Error(`Cannot abort a ${experiment.status} experiment.`);
  }

  return {
    ...experiment,
    status: "aborted",
    completedAtMs: abortedAtMs,
    abortReason: reason.trim(),
  };
}

function resolveVerdict(
  status: ExperimentStatus,
  beforeMedianViews: number,
  currentMedianViews: number,
  medianChangePercent: number | undefined,
): ExperimentVerdict {
  if (status === "aborted") {
    return "aborted";
  }
  if (status === "active") {
    return "in_progress";
  }
  if (
    (medianChangePercent !== undefined && medianChangePercent >= 15) ||
    (beforeMedianViews === 0 && currentMedianViews > 0)
  ) {
    return "improved";
  }
  if (medianChangePercent !== undefined && medianChangePercent <= -15) {
    return "regressed";
  }
  return "flat";
}

export function summarizeExperiment(experiment: SingleVariableExperiment): ExperimentSummary {
  const postsLogged = experiment.posts.length;
  const currentMedianViews = calculateMedian(experiment.posts.map((post) => post.views));
  const medianDelta = currentMedianViews - experiment.beforeMedianViews;
  const medianChangePercent =
    experiment.beforeMedianViews > 0
      ? (medianDelta / experiment.beforeMedianViews) * 100
      : undefined;

  return {
    id: experiment.id,
    status: experiment.status,
    postsLogged,
    postsRemaining: Math.max(0, EXPERIMENT_REQUIRED_POSTS - postsLogged),
    beforeMedianViews: experiment.beforeMedianViews,
    currentMedianViews,
    medianDelta,
    medianChangePercent,
    verdict: resolveVerdict(
      experiment.status,
      experiment.beforeMedianViews,
      currentMedianViews,
      medianChangePercent,
    ),
    repairRow: getRepairRow(experiment.repairRowKey),
  };
}
