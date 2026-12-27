import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAppAtRoute, setFieldValue } from "../test/test-helpers";
import { makeSampleExperiment } from "../test/vault-lab-fixtures";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";

let allowDestructive = false;
const agent = createAgent({ allow: (step) => step.confirm === undefined || allowDestructive });

async function runBatchesSfAndCsvFlow() {
  setupVaultLabMockFetch({ failLabOnce: true });
  renderAppAtRoute("/lab");

  expect(await screen.findByText(/Could not load Lab analytics/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Lab" })).toBeTruthy();
  expect(
    screen.getByRole("img", { name: /Binomial probability of at least one 100K-view hit/iu }),
  ).toBeTruthy();
  expect(screen.getByText(/Single-post red\/green vanity badges are hidden/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Open Batch #1 Retro/iu }));
  expect(await screen.findByText(/Batch #1 Outlier Retro/iu)).toBeTruthy();
  fireEvent.click(screen.getByTestId("batch-retro-ask-agent-btn"));
  expect(await screen.findByTestId("ask-agent-drawer")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close Ask Agent drawer" }));

  setFieldValue(
    screen.getByLabelText(/X Analytics CSV Text/iu),
    "date,impressions\n2026-12-20,650",
  );
  fireEvent.click(screen.getByRole("button", { name: /Import CSV to Lab/iu }));
  expect(await screen.findByText(/Imported 4 new and updated 1 posts/iu)).toBeTruthy();

  setFieldValue(
    screen.getByLabelText(/Paste Posts to Audit/iu),
    "Paid $12 for coffee and learned a pricing lesson.\n\nHappy Friday gm friends!",
  );
  expect(screen.getByTestId("lab-sf-s-count")).toBeTruthy();
  expect(screen.getByTestId("lab-sf-f-count")).toBeTruthy();
}

async function runFunnelsPre1kAnd1kFlow() {
  setupVaultLabMockFetch({ profileOverrides: { currentStage: "pre_1k", followerCount: 120 } });
  const firstRender = renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Funnels & Split/iu }));

  expect(await screen.findByText(/Distribution vs\. Utility \(Bookmark\) Split/iu)).toBeTruthy();
  expect(screen.getByText(/Reach vs\. Conversion Dual-Engine Funnel/iu)).toBeTruthy();
  expect(screen.getByText(/1\. Follows \/ 1K Impressions \(Pre-1K\)/iu)).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>(/Follows \(\+4\)/iu).value).toBe("44");
  expect(screen.getByLabelText<HTMLInputElement>(/Reposts \(\+1\)/iu).value).toBe("8");
  expect(screen.getByLabelText<HTMLInputElement>(/Mutual Replies \(\+20\)/iu).value).toBe("0");
  expect(screen.getByLabelText<HTMLInputElement>(/DMs \(\+5\)/iu).value).toBe("0");
  expect(screen.getByLabelText<HTMLInputElement>(/Reports \(-234\)/iu).value).toBe("0");
  expect(screen.getByLabelText<HTMLInputElement>("Total Impressions").value).toBe("5200");
  setFieldValue(screen.getByLabelText(/Mutual Replies \(\+20\)/iu), "2");
  setFieldValue(screen.getByLabelText("Total Impressions"), "2400");
  setFieldValue(screen.getByLabelText("New Followers"), "12");
  setFieldValue(screen.getByLabelText("Profile Visits"), "30");
  firstRender.unmount();

  setupVaultLabMockFetch({ profileOverrides: { currentStage: "1k_10k", followerCount: 3_400 } });
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Funnels & Split/iu }));
  expect(await screen.findByText(/1\. Follows \/ 1M Impressions$/iu)).toBeTruthy();
}

async function runStallAndRepairStartFlow() {
  setupVaultLabMockFetch();
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Stall, Repair & Retry/iu }));

  expect(await screen.findByText(/Format × Topic Heatmap \(Ch 13\)/iu)).toBeTruthy();
  setFieldValue(screen.getByLabelText("Fresh Topic Tested"), "Local SQLite speed");
  fireEvent.click(screen.getByRole("button", { name: /Add Topic Test/iu }));
  expect(screen.getByText(/Test #1: Local SQLite speed/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Evaluate Stall Diagnosis/iu }));
  expect(await screen.findByTestId("stall-diagnosis-result")).toBeTruthy();
  expect(screen.getByTestId("follows-decay-alert")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Auto-Diagnose Symptom/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Start 10-Post Experiment/iu }));
  expect(await screen.findByTestId("active-experiment-lock")).toBeTruthy();

  expect(screen.getByTestId("resurrection-queue-list")).toBeTruthy();
  expect(screen.getByTestId("resurrection-attempt-post-1").textContent).toContain("Attempt 1/3");
  expect(screen.getByTestId("resurrection-ask-agent-post-1")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Queue verbatim retry for post-1/iu }));
  expect(await screen.findByText(/Attempt 1\/3 queued verbatim into Studio/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Queue new hook retry for post-1/iu }));
  expect(
    await screen.findByText(/Attempt 1\/3 queued with new-hook prompt into Studio/iu),
  ).toBeTruthy();
}

async function runActiveExperimentLifecycleFlow() {
  setupVaultLabMockFetch({ activeExperiment: makeSampleExperiment() });
  renderAppAtRoute("/lab");
  fireEvent.click(await screen.findByRole("tab", { name: /Stall, Repair & Retry/iu }));

  expect(await screen.findByTestId("active-experiment-lock")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Count Post Toward Experiment"), "post-99");
  fireEvent.click(screen.getByRole("button", { name: /Log Post \(\+1\)/iu }));
  expect(await screen.findByText(/Logged post \(4 \/ 10\)/iu)).toBeTruthy();

  const abortStep = {
    steps: [
      {
        ref: "Abort Experiment",
        action: "press",
        args: ["Confirm Abort Experiment"],
      },
    ],
  };
  const refused = await agent.act(abortStep);
  expect(refused.ok).toBe(false);
  expect(screen.getByTestId("active-experiment-lock")).toBeTruthy();

  allowDestructive = true;
  const approved = await agent.act(abortStep);
  expect(approved.ok).toBe(true);
  await waitFor(() => {
    expect(screen.queryByTestId("active-experiment-lock")).toBeNull();
  });
}

describe("LabWorkspace batches, funnels, stall, and repair", () => {
  beforeEach(() => {
    allowDestructive = false;
    vi.restoreAllMocks();
  });
  afterEach(() => vi.restoreAllMocks());

  it("recovers from error, renders Batch-30 + Binomial curve, Retro modal, CSV import, and S/F audit", async () => {
    await runBatchesSfAndCsvFlow();
    expect(screen.getByTestId("lab-sf-s-count")).toBeTruthy();
  });

  it("adapts 6 Core Funnel Ratios across Pre-1K (/1K) and 1K-10K (/1M) stages", async () => {
    await runFunnelsPre1kAnd1kFlow();
    expect(screen.getByText(/1\. Follows \/ 1M Impressions$/iu)).toBeTruthy();
  });

  it("evaluates Stall Diagnosis, starts 10-Post Repair Experiment, and queues Resurrection retries", async () => {
    await runStallAndRepairStartFlow();
    expect(screen.getByText(/Ch 00 · The Whole Thing in Ten Lines/iu)).toBeTruthy();
  });

  it("logs posts on an active 10-post experiment and protects Abort behind data-agent-confirm", async () => {
    await runActiveExperimentLifecycleFlow();
    expect(screen.queryByTestId("active-experiment-lock")).toBeNull();
  });
});
