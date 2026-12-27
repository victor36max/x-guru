import { type Page, expect, test } from "@playwright/test";
import { E2E_STAGED_DRAFT, startIsolatedAgentUiStack } from "./agent-mock-harness";
import { enableFullCockpitMode } from "./e2e-helpers";

function trackPageErrors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
}

function readSessionId(raw: unknown): string {
  if (typeof raw === "object" && raw !== null && "session" in raw) {
    const session: unknown = Reflect.get(raw, "session");
    if (typeof session === "object" && session !== null && "id" in session) {
      const id: unknown = Reflect.get(session, "id");
      if (typeof id === "string" && id.length > 0) {
        return id;
      }
    }
  }
  throw new Error("Expected session.id string from /api/agent/sessions");
}

function readPostsArray(raw: unknown): readonly unknown[] {
  if (typeof raw === "object" && raw !== null && "posts" in raw) {
    const posts: unknown = Reflect.get(raw, "posts");
    if (Array.isArray(posts)) {
      return posts;
    }
  }
  throw new Error("Expected posts array from /api/posts");
}

async function triggerMockUiAgentTurn(serverUrl: string) {
  const sessionRes = await fetch(`${serverUrl}/api/agent/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "E2E UI Bridge Turn" }),
  });
  expect(sessionRes.status).toBe(201);
  const sessionId = readSessionId(await sessionRes.json());
  const turnRes = await fetch(`${serverUrl}/api/agent/sessions/${sessionId}/turns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Take me to Studio, stage my VPS draft, open the publish gate, and notify me.",
    }),
  });
  expect(turnRes.status).toBe(200);
  const turnStreamText = await turnRes.text();
  expect(turnStreamText).toContain("event: tool_execution_end");
  expect(turnStreamText).toContain("event: turn_end");
}

async function assertStudioBridgeOutcome(page: Page, serverUrl: string) {
  await expect(page).toHaveURL(/\/studio$/u, { timeout: 10_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Studio" })).toBeVisible();
  await expect(page.getByLabel("Main Post Copy")).toHaveValue(E2E_STAGED_DRAFT, {
    timeout: 10_000,
  });
  const gateDialog = page.getByTestId("publish-gate-dialog");
  await expect(gateDialog).toBeVisible({ timeout: 10_000 });
  const toast = page.getByTestId("agent-ui-toast");
  await expect(toast).toBeVisible({ timeout: 10_000 });
  await expect(toast).toContainText("Draft staged for human review");
  await expect(toast).toContainText("Check all 5 gates and click ship when ready.");

  const postsRes = await fetch(`${serverUrl}/api/posts`);
  expect(postsRes.status).toBe(200);
  expect(readPostsArray(await postsRes.json())).toHaveLength(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(gateDialog).toBeVisible();
  await expect(toast).toBeVisible();
}

test.describe("Embedded Pi Agent live SSE ui.command bridge", () => {
  test("mock agent turn navigates to /studio, stages editable draft, opens 5-Check Publish Gate, and triggers toast with zero console errors", async ({
    page,
    baseURL,
  }) => {
    if (baseURL === undefined || baseURL.length === 0) {
      throw new Error(
        "Playwright baseURL must be configured via ephemeral port in playwright.config.ts.",
      );
    }
    const stack = await startIsolatedAgentUiStack(baseURL);
    const { consoleErrors, pageErrors } = trackPageErrors(page);
    try {
      await enableFullCockpitMode(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${stack.webUrl}/`);
      await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
      await page.waitForTimeout(300);
      await triggerMockUiAgentTurn(stack.serverUrl);
      await assertStudioBridgeOutcome(page, stack.serverUrl);
      expect(consoleErrors).toStrictEqual([]);
      expect(pageErrors).toStrictEqual([]);
    } finally {
      await stack.cleanup();
    }
  });
});
