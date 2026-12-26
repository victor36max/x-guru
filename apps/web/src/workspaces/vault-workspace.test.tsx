import { fireEvent, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveAgentEntries, renderAppAtRoute, setFieldValue } from "../test/test-helpers";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";

let allowDestructive = false;
const agent = createAgent({ allow: (step) => step.confirm === undefined || allowDestructive });

async function runInterviewFlow() {
  setupVaultLabMockFetch({ failVaultOnce: true });
  renderAppAtRoute("/vault");

  expect(await screen.findByText(/Could not load Vault data/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));

  expect(await screen.findByRole("heading", { name: "Founder Origin Interview" })).toBeTruthy();

  setFieldValue(screen.getByLabelText(/Session Title/iu), "Day 3 Bilingual Dump");
  fireEvent.click(screen.getByRole("button", { name: /Start Interview Session/iu }));
  expect(await screen.findByText(/Started session "Day 3 Bilingual Dump"/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Copy Context Interview Prompt/iu }));
  expect(await screen.findByText(/anti-sycophancy interview prompt ready/iu)).toBeTruthy();

  setFieldValue(
    screen.getByLabelText(/Rough \/ Bilingual Answer or Follow-Up Question/iu),
    "Built an offline tool after wasting 3 weekends on SaaS.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Sharpen to Plain English/iu }));
  expect(await screen.findByTestId("bilingual-clean-preview")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Append Turn/iu }));
  expect(await screen.findByText(/Turn appended to interview transcript/iu)).toBeTruthy();

  const extractButtons = screen.getAllByRole("button", { name: /Extract to Story Bank/iu });
  const firstExtract = extractButtons[0];
  expect(firstExtract).toBeTruthy();
  if (firstExtract !== undefined) fireEvent.click(firstExtract);
  expect(await screen.findByText(/Extracted .* into Personal Story Bank/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Mark Session Complete/iu }));
  expect(await screen.findByText(/Session marked completed/iu)).toBeTruthy();
}

async function runStoryBankFlow() {
  setupVaultLabMockFetch();
  renderAppAtRoute("/vault");
  fireEvent.click(await screen.findByRole("tab", { name: /Story Bank/iu }));

  setFieldValue(await screen.findByLabelText("Story Title"), "Shipped SQLite WAL in 48 Hours");
  setFieldValue(
    screen.getByLabelText("Concrete Lived Detail"),
    "Cut sync latency from 900ms to 2ms.",
  );
  setFieldValue(
    screen.getByLabelText(/Only-I-Know Fact/iu),
    "Benchmarked at 03:14 AM on an M3 MacBook Air.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Save Story Card/iu }));
  expect(await screen.findByText(/Added "Shipped SQLite WAL in 48 Hours"/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Edit story Paid \$4,200/iu }));
  setFieldValue(screen.getByLabelText("Story Title"), "Paid $4,200 Agency Lesson");
  fireEvent.click(screen.getByRole("button", { name: /Update Story/iu }));
  expect(await screen.findByText(/Updated "Paid \$4,200 Agency Lesson"/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Search Stories"), "SQLite WAL");
  expect(screen.getByText("Shipped SQLite WAL in 48 Hours")).toBeTruthy();
  setFieldValue(screen.getByLabelText("Search Stories"), "");

  fireEvent.click(screen.getByRole("button", { name: /Remove story Shipped SQLite WAL/iu }));
  fireEvent.click(await screen.findByRole("button", { name: /Confirm Delete Story/iu }));
  expect(await screen.findByText(/Story card removed/iu)).toBeTruthy();
}

async function runTopicsAndProfileFlow() {
  setupVaultLabMockFetch();
  renderAppAtRoute("/vault");
  fireEvent.click(await screen.findByRole("tab", { name: /3-Topic Lock & Profile/iu }));

  fireEvent.click(
    await screen.findByRole("button", { name: /Fill Money \/ Love \/ Arguing Helper/iu }),
  );
  fireEvent.click(screen.getByRole("button", { name: /Lock Topic Pillars/iu }));
  expect(await screen.findByText(/Locked 3 active topic pillar/iu)).toBeTruthy();

  setFieldValue(
    screen.getByLabelText(/Profile Bio \(Reader-Benefit Audit\)/iu),
    "VP of Synergy and thought leader driving leveraged transformation.",
  );
  fireEvent.click(screen.getByRole("button", { name: /Run 2-Second Profile Scan/iu }));
  expect(await screen.findByText(/Scanner verified:/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Save Bio & Avatar/iu }));
  expect(await screen.findByText(/Saved updated bio & avatar reference/iu)).toBeTruthy();
}

async function runMatrixWinnerFlow() {
  const { spy } = setupVaultLabMockFetch({ matrixWinner: true });
  const first = renderAppAtRoute("/vault");
  fireEvent.click(await screen.findByRole("tab", { name: /3×10 Matrix/iu }));

  expect(await screen.findByTestId("cover-topics-winner-banner")).toBeTruthy();
  expect(screen.getByText(/Winner Found:/iu)).toBeTruthy();
  expect(screen.getByText(/Day 46 Patience Anchor \(Ch 10\)/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Spawn 20-Post Series Sprint/iu }));
  expect(await screen.findByText(/Spawned 20-Post Series Sprint/iu)).toBeTruthy();
  expect(screen.getByTestId("series-sprint-progress-card")).toBeTruthy();
  expect(screen.getByText(/1 \/ 20/iu)).toBeTruthy();
  expect(spy).toHaveBeenCalledWith("/api/posts", expect.objectContaining({ method: "POST" }));
  expect(screen.getByText(/Open Series Part 1 in Studio/iu)).toBeTruthy();

  first.unmount();
  renderAppAtRoute("/vault");
  fireEvent.click(await screen.findByRole("tab", { name: /3×10 Matrix/iu }));
  expect(await screen.findByTestId("series-sprint-progress-card")).toBeTruthy();
  expect(screen.getByText(/1 \/ 20/iu)).toBeTruthy();
}

describe("VaultWorkspace end-to-end tabs", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("recovers from error and runs Text Life-Interviewer with bilingual cleaner & extraction", async () => {
    await runInterviewFlow();
    expect(screen.getByText(/Session marked completed/iu)).toBeTruthy();
  });

  it("creates, edits, searches, and confirms AlertDialog delete in Personal Story Bank", async () => {
    await runStoryBankFlow();
    expect(screen.getByText(/Story card removed/iu)).toBeTruthy();
  });

  it("locks 3-Topic Pillars and runs 2-Second Profile Match Scanner", async () => {
    await runTopicsAndProfileFlow();
    expect(screen.getByTestId("vault-profile-match-score")).toBeTruthy();
  });

  it("shows Day 46 Patience Anchor and spawns 20-Post Series Sprint on >=3/5 winner", async () => {
    await runMatrixWinnerFlow();
    expect(screen.getByTestId("series-sprint-progress-card")).toBeTruthy();
  });
});

describe("VaultWorkspace agent readiness", () => {
  beforeEach(() => {
    allowDestructive = false;
    vi.restoreAllMocks();
  });
  afterEach(() => vi.restoreAllMocks());

  it("exposes named controls and gates destructive story deletion behind data-agent-confirm", async () => {
    setupVaultLabMockFetch();
    renderAppAtRoute("/vault");
    expect(await screen.findByRole("tab", { name: /Story Bank/iu })).toBeTruthy();

    const entries = getActiveAgentEntries(agent);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((e) => Boolean(e.label))).toBe(true);

    const switchTab = await agent.act({
      steps: [{ ref: "Story Bank (1)", action: "click" }],
    });
    expect(switchTab.ok).toBe(true);
    await waitFor(() => {
      expect(screen.getByTestId("story-bank-list")).toBeTruthy();
    });

    const deleteStep = {
      steps: [
        {
          ref: "Remove story Paid $4,200 for a landing page nobody read",
          action: "press",
          args: ["Confirm Delete Story"],
        },
      ],
    };
    const refused = await agent.act(deleteStep);
    expect(refused.ok).toBe(false);
    expect(screen.getByText(/Paid \$4,200 for a landing page nobody read/iu)).toBeTruthy();

    allowDestructive = true;
    const approved = await agent.act(deleteStep);
    expect(approved.ok).toBe(true);
    expect(await screen.findByText(/Story card removed/iu)).toBeTruthy();
  });
});
