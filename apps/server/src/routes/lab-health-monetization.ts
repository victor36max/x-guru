import {
  CREATOR_STUDIO_RETRY_WAIT_DAYS,
  type CreatorStudioApplicationStatus,
  type CreatorStudioPayoutEntry,
  type CreatorStudioState,
  DAY_MS,
  evaluateCreatorStudioReadiness,
} from "@x-guru/core";
import type { ServerContext } from "../context.js";
import { asOptNumber, asOptString, isPlainRecord } from "../http-utils.js";
import type { SaveHealthAuditRequest } from "./lab-health.js";

export function parsePayoutEntries(raw: unknown): CreatorStudioPayoutEntry[] | undefined {
  if (!Array.isArray(raw)) {
    return undefined;
  }
  const out: CreatorStudioPayoutEntry[] = [];
  for (const item of raw as readonly unknown[]) {
    if (!isPlainRecord(item)) continue;
    const paidAt = asOptString(item, "paidAt")?.trim();
    const amountUsd = asOptNumber(item, "amountUsd");
    if (paidAt === undefined || paidAt.length === 0 || amountUsd === undefined || amountUsd < 0) {
      continue;
    }
    const id = asOptString(item, "id")?.trim();
    const impressions = asOptNumber(item, "impressions");
    const notes = asOptString(item, "notes")?.trim();
    out.push({
      ...(id === undefined || id.length === 0 ? {} : { id }),
      paidAt,
      amountUsd,
      ...(impressions === undefined || impressions < 0 ? {} : { impressions }),
      ...(notes === undefined || notes.length === 0 ? {} : { notes }),
    });
  }
  return out;
}

function parseDateMs(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim().length === 0) return undefined;
  const trimmed = raw.trim();
  const normalized = trimmed.length === 10 ? `${trimmed}T00:00:00.000Z` : trimmed;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? undefined : ms;
}

function resolveOptionalDate(
  incoming: string | null | undefined,
  existing: string | undefined,
): string | undefined {
  if (incoming === undefined) return existing;
  if (incoming === null) return undefined;
  const trimmed = incoming.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveRetryEligibleDate(
  input: SaveHealthAuditRequest,
  rejectedAt: string | undefined,
  existingRetryDate: string | undefined,
): string | undefined {
  if (input.retryEligibleDate !== undefined) {
    return resolveOptionalDate(input.retryEligibleDate, existingRetryDate);
  }
  if (input.rejectedAt === undefined) {
    return existingRetryDate;
  }
  const rejectedMs = parseDateMs(rejectedAt);
  if (rejectedMs === undefined) {
    return undefined;
  }
  return new Date(rejectedMs + CREATOR_STUDIO_RETRY_WAIT_DAYS * DAY_MS).toISOString().slice(0, 10);
}

function resolveApplicationStatus(
  inputStatus: CreatorStudioApplicationStatus | undefined,
  existingStatus: CreatorStudioApplicationStatus | undefined,
  rejectedAt: string | undefined,
  appealSubmittedAt: string | undefined,
): CreatorStudioApplicationStatus {
  if (inputStatus !== undefined) return inputStatus;
  if (existingStatus !== undefined) return existingStatus;
  if (appealSubmittedAt !== undefined) return "appealing";
  return rejectedAt === undefined ? "not_applied" : "rejected";
}

function buildCreatorStudioState(
  profile: { readonly planTier: string; readonly verifiedFollowerCount: number },
  input: SaveHealthAuditRequest,
  latestCs: CreatorStudioState | undefined,
): CreatorStudioState {
  const rejectedAt = resolveOptionalDate(input.rejectedAt, latestCs?.rejectedAt);
  const appealSubmittedAt = resolveOptionalDate(
    input.appealSubmittedAt,
    latestCs?.appealSubmittedAt,
  );
  const retryEligibleDate = resolveRetryEligibleDate(
    input,
    rejectedAt,
    latestCs?.retryEligibleDate,
  );
  const originalPostsOnly = input.originalPostsOnly ?? latestCs?.originalPostsOnly ?? true;
  return {
    activePaidPlan: profile.planTier !== "free",
    verifiedFollowersCount: profile.verifiedFollowerCount,
    verifiedHomeImpressions90d:
      input.verifiedHomeImpressions90d ?? latestCs?.verifiedHomeImpressions90d ?? 0,
    ageAndCountryEligible: input.ageAndCountryEligible ?? latestCs?.ageAndCountryEligible ?? true,
    originalPostsOnly,
    identityVerified: input.identityVerified ?? latestCs?.identityVerified ?? false,
    payoutAccountConnected:
      input.payoutAccountConnected ?? latestCs?.payoutAccountConnected ?? false,
    applicationStatus: resolveApplicationStatus(
      input.applicationStatus,
      latestCs?.applicationStatus,
      rejectedAt,
      appealSubmittedAt,
    ),
    ...(rejectedAt === undefined ? {} : { rejectedAt }),
    ...(appealSubmittedAt === undefined ? {} : { appealSubmittedAt }),
    ...(retryEligibleDate === undefined ? {} : { retryEligibleDate }),
    payouts: input.payouts === undefined ? [...(latestCs?.payouts ?? [])] : [...input.payouts],
  };
}

export function buildMonetizationState(
  ctx: ServerContext,
  input: SaveHealthAuditRequest,
  latestCs: CreatorStudioState | undefined,
) {
  const profile = ctx.getDb().repos.profile.getOrCreateProfile();
  const state = buildCreatorStudioState(profile, input, latestCs);
  const report = evaluateCreatorStudioReadiness(
    {
      planTier: profile.planTier,
      subscriptionActive: state.activePaidPlan,
      verifiedFollowers: state.verifiedFollowersCount,
      verifiedHomeTimelineOriginalImpressions90d: state.verifiedHomeImpressions90d,
      ageYears: state.ageAndCountryEligible ? 21 : 17,
      eligibleCountry: state.ageAndCountryEligible,
      originalPostsOnly: state.originalPostsOnly ?? true,
      identityCheckCompleted: state.identityVerified,
      payoutAccountConnected: state.payoutAccountConnected,
      appealUsed: state.appealSubmittedAt !== undefined,
      lastRejectionAtMs: parseDateMs(state.rejectedAt),
    },
    ctx.now().getTime(),
  );
  return { state, report };
}
