import type { CreatorStudioPayoutEntry } from "@x-guru/core";
import type { HealthHistoryResponseDto } from "../lib";
import type { LabMockSlice } from "./lab-mock-handlers";
import { makeSampleHealthHistory } from "./vault-lab-fixtures";

function toMockPayouts(raw: unknown): CreatorStudioPayoutEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: CreatorStudioPayoutEntry[] = [];
  for (const item of raw as readonly unknown[]) {
    if (typeof item !== "object" || item === null) continue;
    const rec = Object.fromEntries(Object.entries(item));
    if (typeof rec["paidAt"] === "string" && typeof rec["amountUsd"] === "number") {
      out.push({
        ...(typeof rec["id"] === "string" ? { id: rec["id"] } : {}),
        paidAt: rec["paidAt"],
        amountUsd: rec["amountUsd"],
        ...(typeof rec["impressions"] === "number" ? { impressions: rec["impressions"] } : {}),
      });
    }
  }
  return out;
}

function resolveMockOptDate(raw: unknown, fallback: string | undefined): string | undefined {
  if (raw === undefined) return fallback;
  if (raw === null || typeof raw !== "string") return undefined;
  return raw.trim().length > 0 ? raw.trim() : undefined;
}

function resolveMockAppStatus(
  raw: unknown,
  fallback: "appealing" | "rejected" | "pending" | "approved" | "not_applied",
) {
  if (raw === "appealing" || raw === "rejected" || raw === "pending" || raw === "approved") {
    return raw;
  }
  return raw === "not_applied" ? "not_applied" : fallback;
}

function mergeMockCreatorStudio(
  state: LabMockSlice,
  body: Record<string, unknown>,
  prevCs: NonNullable<HealthHistoryResponseDto["latest"]>["creatorStudioJson"],
) {
  const rejectedAt = resolveMockOptDate(body["rejectedAt"], prevCs?.rejectedAt);
  const appealSubmittedAt = resolveMockOptDate(
    body["appealSubmittedAt"],
    prevCs?.appealSubmittedAt,
  );
  const retryEligibleDate = resolveMockOptDate(
    body["retryEligibleDate"],
    prevCs?.retryEligibleDate,
  );
  return {
    activePaidPlan: state.profileResp.profile.planTier !== "free",
    verifiedFollowersCount: state.profileResp.profile.verifiedFollowerCount,
    verifiedHomeImpressions90d:
      typeof body["verifiedHomeImpressions90d"] === "number"
        ? body["verifiedHomeImpressions90d"]
        : (prevCs?.verifiedHomeImpressions90d ?? 0),
    ageAndCountryEligible:
      typeof body["ageAndCountryEligible"] === "boolean"
        ? body["ageAndCountryEligible"]
        : (prevCs?.ageAndCountryEligible ?? true),
    originalPostsOnly:
      typeof body["originalPostsOnly"] === "boolean"
        ? body["originalPostsOnly"]
        : (prevCs?.originalPostsOnly ?? true),
    identityVerified:
      typeof body["identityVerified"] === "boolean"
        ? body["identityVerified"]
        : (prevCs?.identityVerified ?? false),
    payoutAccountConnected:
      typeof body["payoutAccountConnected"] === "boolean"
        ? body["payoutAccountConnected"]
        : (prevCs?.payoutAccountConnected ?? false),
    applicationStatus: resolveMockAppStatus(
      body["applicationStatus"],
      prevCs?.applicationStatus ?? "not_applied",
    ),
    ...(rejectedAt === undefined ? {} : { rejectedAt }),
    ...(appealSubmittedAt === undefined ? {} : { appealSubmittedAt }),
    ...(retryEligibleDate === undefined ? {} : { retryEligibleDate }),
    payouts: Array.isArray(body["payouts"])
      ? toMockPayouts(body["payouts"])
      : (prevCs?.payouts ?? []),
  };
}

export function mergeMockHealthAudit(
  state: LabMockSlice,
  body: Record<string, unknown>,
): NonNullable<HealthHistoryResponseDto["latest"]> {
  const base =
    state.healthHistory.latest ??
    makeSampleHealthHistory(state.profileResp.profile.planTier).latest;
  if (base === null) throw new Error("Expected sample health audit");
  return {
    ...base,
    id: `health-${String(state.healthHistory.history.length + 1)}`,
    medianViewsPerPost:
      typeof body["medianViewsPerPost"] === "number"
        ? body["medianViewsPerPost"]
        : base.medianViewsPerPost,
    creatorStudioJson: mergeMockCreatorStudio(state, body, base.creatorStudioJson),
  };
}
