import { expect, test } from "@playwright/test";

test.describe("X-Guru boot smoke", () => {
  test("boots Sync-First Onboarding Gate on fresh unsynced state and reveals full cockpit via escape hatch + Show all tools with zero console or page errors", async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    const healthResponse = await request.get("/health");
    expect(healthResponse.status()).toBe(200);
    await expect(healthResponse.json()).resolves.toStrictEqual({
      status: "ok",
      app: "X-Guru",
      version: "0.0.1",
    });

    await page.goto("/");

    await expect(page.getByTestId("onboarding-gate")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Workspaces" })).toHaveCount(0);

    await page.getByTestId("onboarding-skip-offline-btn").click();
    await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Workspaces" });
    await expect(nav.getByRole("link", { name: /Today/u })).toBeVisible();
    await expect(nav.getByRole("link", { name: /Studio/u })).toBeVisible();
    await expect(nav.getByRole("link", { name: /Radar & Rooms/u })).toBeVisible();
    await expect(nav.getByRole("link", { name: /Vault/u })).toBeVisible();
    await expect(nav.getByRole("link", { name: /Lab/u })).toHaveCount(0);

    await page.getByTestId("show-all-tools-switch").click();
    await expect(nav.getByRole("link", { name: /Lab/u })).toBeVisible();
    await expect(page.getByTestId("stage-badge")).toContainText("Stage 0 · 0–99");
    await expect(page.getByTestId("xapi-master-pill")).toContainText("X API ON · Manual Sync");
    await expect(page.getByTestId("reply-cap-pill")).toContainText("Replies: 0 / 80");

    expect(consoleErrors).toStrictEqual([]);
    expect(pageErrors).toStrictEqual([]);
  });
});
