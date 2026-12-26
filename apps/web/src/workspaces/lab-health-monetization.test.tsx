import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractUrl,
  getActiveAgentEntries,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";

const agent = createAgent();

function parsePostedJson(
  spy: ReturnType<typeof setupVaultLabMockFetch>["spy"],
  pathPart: string,
): unknown {
  const matches = spy.mock.calls.filter(
    ([input, init]) => extractUrl(input).includes(pathPart) && init?.method === "POST",
  );
  const last = matches.at(-1);
  const rawBody = typeof last?.[1]?.body === "string" ? last[1].body : "{}";
  return JSON.parse(rawBody);
}

async function runHealthAndShadowbanFlow() {
  const { spy } = setupVaultLabMockFetch({ profileOverrides: { planTier: "premium_plus" } });
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Health & Shadowban/iu }));

  expect(await screen.findByTestId("lab-health-verdict")).toBeTruthy();
  expect(screen.getByTestId("shadowban-status-badge").textContent).toContain("Clear");

  const verifyCheckbox = screen.getByRole("checkbox", {
    name: /Phone\/email verification offered at login/iu,
  });
  fireEvent.click(verifyCheckbox);
  expect(await screen.findByTestId("shadowban-critical-warning")).toBeTruthy();
  expect(screen.getByTestId("shadowban-critical-warning").textContent).toMatch(
    /CRITICAL: Verify phone\/email immediately/iu,
  );

  const saveBtn = screen.getByRole("button", { name: /Save Health & Shadowban Audit/iu });
  const healthForm = saveBtn.closest("form");
  expect(healthForm).toBeTruthy();
  if (healthForm !== null) fireEvent.submit(healthForm);
  expect(await screen.findByText(/Saved weekly health audit \(first failing step:/iu)).toBeTruthy();
  expect(parsePostedJson(spy, "/api/lab/health")).toMatchObject({
    verifiedHomeImpressions90d: 120_000,
    identityVerified: true,
  });

  const checklistSteps = screen.getAllByRole("checkbox", { name: /^1\./u });
  const stepOne = checklistSteps.at(-1);
  expect(stepOne).toBeTruthy();
  if (stepOne !== undefined) fireEvent.click(stepOne);
  expect(screen.getByText(/1 \/ 19/iu)).toBeTruthy();
}

async function runMonetizationStageFlow() {
  setupVaultLabMockFetch({ profileOverrides: { currentStage: "pre_1k", followerCount: 150 } });
  const preRender = renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Monetization & Runway/iu }));

  expect(await screen.findByTestId("ninety-day-runway-card")).toBeTruthy();
  expect(screen.getByTestId("day-zero-paperwork-card")).toBeTruthy();
  expect(screen.getByTestId("creator-studio-collapsible-trigger")).toBeTruthy();
  fireEvent.click(screen.getByTestId("creator-studio-collapsible-trigger"));
  expect(await screen.findByText(/Qualified-Impression Volatility/iu)).toBeTruthy();
  expect(screen.getByTestId("payout-periods-empty")).toBeTruthy();
  expect(screen.getByTestId("payout-blended-rate").textContent).toContain("No payouts logged");
  preRender.unmount();

  const { spy } = setupVaultLabMockFetch({
    profileOverrides: { currentStage: "1k_10k", followerCount: 2_800, verifiedFollowerCount: 540 },
  });
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Monetization & Runway/iu }));

  expect(
    await screen.findByText(/Creator Studio Readiness Bar & Payout Volatility \(Ch 17\)/iu),
  ).toBeTruthy();
  expect(screen.queryByTestId("creator-studio-collapsible-trigger")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /Save Creator Studio Readiness/iu }));
  expect(await screen.findByText(/Saved Creator Studio readiness/iu)).toBeTruthy();
  expect(parsePostedJson(spy, "/api/lab/health")).toMatchObject({
    postLabelsClean: true,
    searchLatestVisible: true,
    flaggedTriggers: [],
  });

  const destInput = screen.getByLabelText("Destination URL");
  setFieldValue(destInput, "https://example.com/kit");
  setFieldValue(screen.getByLabelText("UTM Campaign"), "spring-kit-launch");
  setFieldValue(screen.getByLabelText("Clicks"), "80");
  setFieldValue(screen.getByLabelText("Signups"), "16");
  setFieldValue(screen.getByLabelText("Revenue ($)"), "196");
  const convForm = destInput.closest("form");
  expect(convForm).toBeTruthy();
  if (convForm !== null) fireEvent.submit(convForm);
  expect(await screen.findByText(/Logged off-platform UTM\/conversion entry/iu)).toBeTruthy();
}

async function runCreatorStudioPersistenceFlow() {
  const { spy } = setupVaultLabMockFetch({
    profileOverrides: { currentStage: "1k_10k", followerCount: 2_800, verifiedFollowerCount: 540 },
  });
  const first = renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Monetization & Runway/iu }));

  fireEvent.click(screen.getByRole("checkbox", { name: /Original posts only/iu }));
  setFieldValue(screen.getByLabelText(/Last Rejection Date/iu), "2026-12-10");
  fireEvent.click(screen.getByRole("checkbox", { name: /1 appeal already used/iu }));

  const payoutInput = screen.getByLabelText("Payout ($ USD)");
  const payoutForm = payoutInput.closest("form");
  expect(payoutForm).toBeTruthy();
  setFieldValue(payoutInput, "1500");
  setFieldValue(screen.getByLabelText("Impressions"), "5000000");
  if (payoutForm !== null) fireEvent.submit(payoutForm);
  const saveBtn = await screen.findByRole("button", { name: /Save Creator Studio Readiness/iu });
  fireEvent.click(saveBtn);
  expect(await screen.findByText(/Saved Creator Studio readiness/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /Health & Shadowban/iu }));
  const saveHealthBtn = await screen.findByRole("button", {
    name: /Save Health & Shadowban Audit/iu,
  });
  const healthForm = saveHealthBtn.closest("form");
  if (healthForm !== null) fireEvent.submit(healthForm);
  expect(await screen.findByText(/Saved weekly health audit/iu)).toBeTruthy();

  expect(parsePostedJson(spy, "/api/lab/health")).toMatchObject({
    originalPostsOnly: false,
    rejectedAt: "2026-12-10",
    applicationStatus: "appealing",
    payouts: [{ paidAt: "Period 1", amountUsd: 1500, impressions: 5_000_000 }],
  });
  first.unmount();

  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Monetization & Runway/iu }));
  expect(await screen.findByTestId("payout-periods-list")).toBeTruthy();
}

describe("LabWorkspace health, shadowban, checklist, and monetization", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it("runs 5-Number Health Wizard, 6-Step Shadowban Audit with login-verification warning, and 19-Step Checklist", async () => {
    await runHealthAndShadowbanFlow();
    expect(screen.getByText(/Official X Rate-Ceiling Monitor/iu)).toBeTruthy();
    expect(screen.getByText(/Replies Today:/iu).className).toContain("tnum");
  });

  it("collapses Creator Studio in Pre-1K, expands in 1K-10K, keeps Day-0 paperwork visible, and logs UTM conversions", async () => {
    await runMonetizationStageFlow();
    expect(screen.getByText(/spring-kit-launch/iu)).toBeTruthy();
  });

  it("persists Ch 17 rejection, appeal, originality, and payouts across Monetization and Health saves", async () => {
    await runCreatorStudioPersistenceFlow();
    expect(screen.getByTestId("creator-studio-retry-status").textContent).toMatch(
      /Appeal already used/iu,
    );
  });

  it("exposes named Lab controls to createAgent() and switches tabs cleanly", async () => {
    setupVaultLabMockFetch();
    renderAppAtRoute("/lab");
    expect(await screen.findByRole("tab", { name: /Health & Shadowban/iu })).toBeTruthy();

    const entries = getActiveAgentEntries(agent);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((e) => Boolean(e.label))).toBe(true);

    const switchRes = await agent.act({
      steps: [{ ref: "Health & Shadowban", action: "click" }],
    });
    expect(switchRes.ok).toBe(true);
    await waitFor(() => {
      expect(screen.getByTestId("lab-health-verdict")).toBeTruthy();
    });
  });
});
