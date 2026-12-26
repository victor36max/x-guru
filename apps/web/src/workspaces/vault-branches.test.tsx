import { fireEvent, screen } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { LIFE_INTERVIEW_PROMPT, LIFE_INTERVIEW_STARTER_QUESTIONS } from "@x-guru/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeXApiStatus,
  renderAppAtRoute,
  setFieldValue,
} from "../test/test-helpers";
import {
  SAMPLE_TOPICS,
  makeSampleInterview,
  makeSampleIntro,
  makeSampleMatrix,
  makeSamplePost,
  makeSampleStory,
} from "../test/vault-lab-fixtures";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";

const agent = createAgent();

function mockFailingVaultMutations() {
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      return Promise.resolve(jsonResponse({ error: "Vault write failed" }, 500));
    }
    if (url.includes("/api/vault/interviews")) {
      return Promise.resolve(
        jsonResponse({
          verbatimPrompt: LIFE_INTERVIEW_PROMPT,
          starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
          sessions: [
            makeSampleInterview({ id: "iv-1", title: "Session Alpha" }),
            makeSampleInterview({
              id: "iv-2",
              title: "Session Beta",
              status: "completed",
              turnsJson: [],
              starterQuestionIndex: null,
            }),
          ],
        }),
      );
    }
    if (url.includes("/api/vault/stories")) {
      return Promise.resolve(jsonResponse({ stories: [makeSampleStory({ topicPillarId: null })] }));
    }
    if (url.includes("/api/vault/intros")) {
      return Promise.resolve(jsonResponse({ pinned: makeSampleIntro(), versions: [] }));
    }
    if (url.includes("/api/posts"))
      return Promise.resolve(jsonResponse({ posts: [makeSamplePost()] }));
    if (url.includes("/api/lab/matrix"))
      return Promise.resolve(jsonResponse(makeSampleMatrix(true)));
    if (url.includes("/api/profile")) {
      return Promise.resolve(jsonResponse({ ...makeProfileResponse(), topics: SAMPLE_TOPICS }));
    }
    if (url.includes("/api/xapi/status")) return Promise.resolve(jsonResponse(makeXApiStatus()));
    return Promise.resolve(jsonResponse(makeLiveSnapshot()));
  });
}

async function runVaultSelectAndSessionSwitchFlow() {
  setupVaultLabMockFetch();
  renderAppAtRoute("/vault");
  expect(await screen.findByRole("heading", { name: "Founder Origin Interview" })).toBeTruthy();

  await agent.act({
    steps: [
      { ref: "Brain-Dump Language", action: "setValue", args: ["English (rough notes)"] },
      { ref: "Turn Speaker", action: "setValue", args: ["Interviewer follow-up question"] },
    ],
  });

  fireEvent.click(screen.getByRole("tab", { name: /Story Bank/iu }));
  expect(await screen.findByTestId("story-bank-list")).toBeTruthy();
  await agent.act({
    steps: [
      { ref: "Topic Pillar", action: "setValue", args: ["Slot 1: Local-first software"] },
      { ref: "Filter by Pillar", action: "setValue", args: ["Local-first software"] },
    ],
  });

  fireEvent.click(screen.getByRole("tab", { name: /3-Topic Lock & Profile/iu }));
  expect(await screen.findByLabelText("Pillar Slot 1")).toBeTruthy();
  await agent.act({
    steps: [{ ref: "Slot 1 Category", action: "setValue", args: ["Custom pillar"] }],
  });
}

async function runVaultMutationErrorsFlow() {
  mockFailingVaultMutations();
  renderAppAtRoute("/vault");
  expect(await screen.findByRole("heading", { name: "Session Alpha" })).toBeTruthy();

  setFieldValue(
    screen.getByLabelText(/Rough \/ Bilingual Answer or Follow-Up Question/iu),
    "Rough draft line for error checks",
  );
  fireEvent.click(screen.getByRole("button", { name: /Sharpen to Plain English/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Append Turn/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Extract to Story Bank/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Mark Session Complete/iu }));
  expect((await screen.findAllByText(/Vault write failed/iu)).length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole("button", { name: /Session Beta/iu }));
  expect(await screen.findByText(/No turns logged yet/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /Story Bank/iu }));
  setFieldValue(await screen.findByLabelText("Story Title"), "Err story");
  setFieldValue(screen.getByLabelText("Concrete Lived Detail"), "Detail");
  setFieldValue(screen.getByLabelText(/Only-I-Know Fact/iu), "Fact");
  fireEvent.click(screen.getByRole("button", { name: /Save Story Card/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Remove story Paid \$4,200/iu }));
  fireEvent.click(await screen.findByRole("button", { name: /Confirm Delete Story/iu }));

  fireEvent.click(screen.getByRole("tab", { name: /3-Topic Lock & Profile/iu }));
  fireEvent.click(await screen.findByRole("button", { name: /Lock Topic Pillars/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Save Bio & Avatar/iu }));

  fireEvent.click(screen.getByRole("tab", { name: /3×10 Matrix/iu }));
  fireEvent.click(await screen.findByRole("button", { name: /Spawn 20-Post Series Sprint/iu }));
  expect(await screen.findByText(/Vault write failed/iu)).toBeTruthy();
}

describe("VaultWorkspace extended select and error branches", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("handles SelectField changes across Interview, Story Bank, and Topic Pillars", async () => {
    await runVaultSelectAndSessionSwitchFlow();
    expect(screen.getByLabelText("Pillar Slot 1")).toBeTruthy();
  });

  it("handles session switching, empty transcript, and Vault mutation error branches", async () => {
    await runVaultMutationErrorsFlow();
    expect(screen.getByText(/Vault write failed/iu)).toBeTruthy();
  });
});
