import { expect, test } from "@playwright/test";

test.describe("X-Guru boot smoke", () => {
  test("boots web + server on ephemeral ports with zero console or page errors", async ({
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

    await expect(page.getByRole("heading", { level: 1, name: "X-Guru" })).toBeVisible();
    await expect(
      page.getByText("Local-first X writing and audience-growth operating system."),
    ).toBeVisible();

    expect(consoleErrors).toStrictEqual([]);
    expect(pageErrors).toStrictEqual([]);
  });
});
