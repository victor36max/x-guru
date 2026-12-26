import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { jsonReq } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createTestServer() {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-lh-"));
  const dbHandle = openDatabase({ dbPath: join(dir, "xguru.db") });
  const runtime = createServerRuntime({
    dbHandle,
    dataDir: dir,
    env: {},
    now: () => new Date("2026-12-26T12:00:00.000Z"),
    ssePollIntervalMs: 0,
  });
  cleanups.push(() => {
    runtime.close();
    dbHandle.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return runtime;
}

const SAMPLE_MONETIZATION_PAYLOAD = {
  medianViewsPerPost: 1_200,
  engagementRatePct: 1.1,
  nonFollowerRepliesPresent: true,
  flaggedTriggers: ["rapid_reply_burst"],
  verifiedHomeImpressions90d: 350_000,
  ageAndCountryEligible: true,
  originalPostsOnly: false,
  identityVerified: true,
  payoutAccountConnected: true,
  applicationStatus: "appealing",
  rejectedAt: "2026-12-10",
  appealSubmittedAt: "2026-12-12",
  payouts: [
    { id: "p-1", paidAt: "Nov 2026", amountUsd: 1200, impressions: 4_000_000, notes: "pool" },
    { paidAt: "", amountUsd: 500 },
  ],
};

const EXPECTED_CS_STATE = {
  verifiedHomeImpressions90d: 350_000,
  originalPostsOnly: false,
  identityVerified: true,
  payoutAccountConnected: true,
  applicationStatus: "appealing",
  rejectedAt: "2026-12-10",
  appealSubmittedAt: "2026-12-12",
  retryEligibleDate: "2027-01-21",
  payouts: [
    { id: "p-1", paidAt: "Nov 2026", amountUsd: 1200, impressions: 4_000_000, notes: "pool" },
  ],
};

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

async function verifyRoundTripPreservation() {
  const { app } = createTestServer();
  const saveRes = await app.request(
    jsonReq("/api/lab/health", "POST", SAMPLE_MONETIZATION_PAYLOAD),
  );
  expect(saveRes.status).toBe(201);
  await expect(saveRes.json()).resolves.toMatchObject({
    audit: { creatorStudioJson: EXPECTED_CS_STATE },
    monetization: {
      checks: { meetsOriginalityRequirement: false },
      retryTracker: { hasPriorRejection: true, canAppeal: false, canReapplyNow: false },
    },
  });

  const healthOnlyRes = await app.request(
    jsonReq("/api/lab/health", "POST", {
      medianViewsPerPost: 1_800,
      engagementRatePct: 1.6,
      nonFollowerRepliesPresent: true,
    }),
  );
  expect(healthOnlyRes.status).toBe(201);

  return (await app.request("/api/lab/health")).json();
}

async function verifyExplicitClearing(): Promise<unknown> {
  const { app } = createTestServer();
  await app.request(jsonReq("/api/lab/health", "POST", SAMPLE_MONETIZATION_PAYLOAD));

  const clearRes = await app.request(
    jsonReq("/api/lab/health", "POST", {
      medianViewsPerPost: 2_000,
      originalPostsOnly: true,
      applicationStatus: "not_applied",
      rejectedAt: null,
      appealSubmittedAt: null,
      retryEligibleDate: null,
      payouts: [],
    }),
  );
  expect(clearRes.status).toBe(201);
  return clearRes.json();
}

describe("Lab health CreatorStudioState persistence (/api/lab/health)", () => {
  it("persists Ch 17 CreatorStudioState fields and preserves them on subsequent Health-only saves", async () => {
    await expect(verifyRoundTripPreservation()).resolves.toMatchObject({
      latest: {
        medianViewsPerPost: 1_800,
        shadowbanStepsJson: { flaggedTriggers: ["rapid_reply_burst"] },
        creatorStudioJson: EXPECTED_CS_STATE,
      },
    });
  });

  it("clears optional Ch 17 dates and payouts when explicitly nulled or emptied", async () => {
    await expect(verifyExplicitClearing()).resolves.toMatchObject({
      audit: {
        creatorStudioJson: {
          originalPostsOnly: true,
          applicationStatus: "not_applied",
          payouts: [],
        },
      },
      monetization: {
        checks: { meetsOriginalityRequirement: true },
        retryTracker: { hasPriorRejection: false, canReapplyNow: true },
      },
    });
  });
});
