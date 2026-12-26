import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { jsonReq, readEntityId } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createTestServer() {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-tools-"));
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

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("Studio hooks & sendability routes", () => {
  it("runs hook archetypes/checks and sendability validation", async () => {
    const { app } = createTestServer();
    expect((await app.request("/api/studio/hooks/archetypes")).status).toBe(200);
    const hookBody = {
      line1: "Don't buy a baby crib",
      line2: "Put a $180 floor mattress down instead so you stop waking up at 3am.",
      fiveLines: ["L1", "L2", "L3", "L4", "L5"],
      selectedSlot: 5,
      archetypeId: "wrong_instruction",
      frameValues: ["buying cribs", "using floor mattresses"],
    };
    await expect(
      (await app.request(jsonReq("/api/studio/hooks/check", "POST", hookBody))).json(),
    ).resolves.toMatchObject({
      dishwasher: { passed: true },
      payoff: { passed: true },
      fiveLine: { complete: true },
    });
    const sendBody = {
      sentence: "Someone will send this to her husband because he always overpacks for trips.",
    };
    await expect(
      (await app.request(jsonReq("/api/studio/sendability", "POST", sendBody))).json(),
    ).resolves.toMatchObject({ valid: true });
  });
});

describe("Studio 1-to-5 multiplier & format scorer", () => {
  it("runs 1-to-5 pivots and viral format scorer", async () => {
    const { app } = createTestServer();
    const multRes = await app.request(
      jsonReq("/api/studio/multiply", "POST", {
        title: "SQLite in production",
        coreIdea: "Cut server cost from $480 to $12/mo.",
        currentShape: "before_after",
      }),
    );
    expect(multRes.status).toBe(200);
    await expect(multRes.text()).resolves.toContain('"change_person"');

    const scoreBody = {
      oneSecondGrasp: true,
      selfLocation: true,
      slightlyWrong: true,
      oneToOneSendable: true,
      tuesdayPotatoRepeatable: true,
    };
    await expect(
      (await app.request(jsonReq("/api/studio/format-score", "POST", scoreBody))).json(),
    ).resolves.toMatchObject({ scorecard: { score: 5, verdict: "repeatable_format" } });
  });
});

describe("Visual assets CRUD & V2 comment-mine linking", () => {
  it("links V2 comment mines to V2 posts and manages visual assets CRUD", async () => {
    const { app } = createTestServer();
    const v1Id = await readEntityId(
      await app.request(jsonReq("/api/posts", "POST", { body: "Coffee V1" })),
      "post",
    );
    const v2Id = await readEntityId(
      await app.request(jsonReq("/api/posts", "POST", { kind: "v2", body: "Coffee V2" })),
      "post",
    );
    await app.request(
      jsonReq("/api/studio/v2/mine", "POST", {
        sourcePostId: v1Id,
        persist: true,
        comments: ["You forgot Vienna!"],
      }),
    );
    await expect(
      (
        await app.request(
          jsonReq(`/api/posts/${v1Id}/comment-mines/link-v2`, "POST", { v2PostId: v2Id }),
        )
      ).json(),
    ).resolves.toMatchObject({ mines: [{ v2PostId: v2Id, includedInV2: true }] });

    const assetId = await readEntityId(
      await app.request(
        jsonReq("/api/studio/visual-assets", "POST", {
          postId: v1Id,
          templateType: "quadrant",
          title: "Coffee Map",
          watermarkHandle: "@demo_builder",
          specJson: { items: [{ label: "Espresso", x: 0.8, y: 0.9 }], theme: "midnight_enamel" },
        }),
      ),
      "asset",
    );
    expect((await app.request(`/api/studio/visual-assets?postId=${v1Id}`)).status).toBe(200);
    expect(
      (
        await app.request(
          jsonReq(`/api/studio/visual-assets/${assetId}`, "PATCH", { numericQaVerified: true }),
        )
      ).status,
    ).toBe(200);
  });
});

describe("Vault intros, updateIntroMetrics & profile audit (/api/vault)", () => {
  it("creates, pins, updates metrics on intros, and runs 2-second profile audit", async () => {
    const { app } = createTestServer();
    const introId = await readEntityId(
      await app.request(
        jsonReq("/api/vault/intros", "POST", {
          line1Number: "12 years.",
          line2Role: "Founder.",
          line3Splinter: "Local tools.",
          line4Who: "Say hi.",
        }),
      ),
      "intro",
    );
    expect((await app.request(`/api/vault/intros/${introId}/pin`, { method: "POST" })).status).toBe(
      200,
    );
    await expect(
      (
        await app.request(
          jsonReq(`/api/vault/intros/${introId}/metrics`, "PATCH", {
            views: 4200,
            followsGained: 31,
          }),
        )
      ).json(),
    ).resolves.toMatchObject({ intro: { views: 4200, followsGained: 31 } });
    expect(
      (
        await app.request(
          jsonReq("/api/vault/profile-audit", "POST", { bioText: "Plain SQLite lessons." }),
        )
      ).status,
    ).toBe(200);
  });
});
