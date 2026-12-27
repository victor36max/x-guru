import { expect, test } from "@playwright/test";

test.describe("X-Guru API & HITL boundary E2E", () => {
  test("boots with X API ON by default (unconfigured, zero polling), serves SSE snapshot, and enforces HITL publish gate", async ({
    request,
  }) => {
    const statusRes = await request.get("/api/xapi/status");
    expect(statusRes.status()).toBe(200);
    await expect(statusRes.json()).resolves.toMatchObject({
      xApiEnabled: true,
      xApiConfigured: false,
      hasSyncedProfile: false,
      stageTier: "stage_0_foundation",
    });

    const snapRes = await request.get("/api/events/snapshot");
    expect(snapRes.status()).toBe(200);
    await expect(snapRes.json()).resolves.toMatchObject({ xApiEnabled: true });

    const sseRes = await request.get("/api/events/stream?once=1");
    expect(sseRes.status()).toBe(200);
    expect(await sseRes.text()).toContain("event: connected");

    const postRes = await request.post("/api/posts", {
      data: { body: "E2E scratch post with $10 concrete detail." },
    });
    expect(postRes.status()).toBe(201);
    const created: unknown = await postRes.json();
    const postId =
      typeof created === "object" &&
      created !== null &&
      "post" in created &&
      typeof created.post === "object" &&
      created.post !== null &&
      "id" in created.post &&
      typeof created.post.id === "string"
        ? created.post.id
        : "";
    expect(postId.length).toBeGreaterThan(0);

    // Must reject publish without 5-Check Gate + human confirmation token
    const rejectedRes = await request.post(`/api/posts/${postId}/publish`, {
      data: { gate_passed: false },
    });
    expect(rejectedRes.status()).toBe(403);
  });
});
