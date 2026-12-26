import type { AccountStage, PlanTier } from "@x-guru/core";

const STAGE_LABELS: Readonly<Record<AccountStage, string>> = {
  pre_1k: "Pre-1K",
  "1k_10k": "1K–10K",
  "10k_plus": "10K+",
};

const PLAN_LABELS: Readonly<Record<PlanTier, string>> = {
  free: "Free",
  premium: "Premium",
  premium_plus: "Premium+",
};

export function formatStageLabel(stage: AccountStage): string {
  return STAGE_LABELS[stage];
}

export function formatPlanLabel(tier: PlanTier): string {
  return PLAN_LABELS[tier];
}

export function recommendStageFromFollowers(followers: number): AccountStage {
  if (followers >= 10_000) {
    return "10k_plus";
  }
  if (followers >= 1000) {
    return "1k_10k";
  }
  return "pre_1k";
}

export function formatCountdownMs(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function splitPastedPosts(rawText: string): readonly string[] {
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return [];
  }
  return trimmed
    .split(/\n\s*\n+|\n---+\n/u)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0)
    .slice(0, 10);
}

export function formatHandle(handle: string): string {
  const clean = handle.trim().replace(/^@+/u, "");
  return clean.length === 0 ? "@uncalibrated" : `@${clean}`;
}
