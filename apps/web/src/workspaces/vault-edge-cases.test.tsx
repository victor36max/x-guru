import { fireEvent, screen } from "@testing-library/react";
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
import { makeSampleMatrix } from "../test/vault-lab-fixtures";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";

function resolveEmptyVaultGet(url: string, failState: { matrix: boolean }): Response {
  if (url.includes("/api/vault/interviews")) {
    return jsonResponse({
      verbatimPrompt: LIFE_INTERVIEW_PROMPT,
      starterQuestions: LIFE_INTERVIEW_STARTER_QUESTIONS,
      sessions: [],
    });
  }
  if (url.includes("/api/vault/stories")) return jsonResponse({ stories: [] });
  if (url.includes("/api/vault/intros")) return jsonResponse({ pinned: null, versions: [] });
  if (url.includes("/api/posts")) return jsonResponse({ posts: [] });
  if (url.includes("/api/lab/matrix")) {
    if (failState.matrix) {
      failState.matrix = false;
      return jsonResponse({ error: "matrix down" }, 500);
    }
    return jsonResponse({
      ...makeSampleMatrix(false),
      topics: [],
      winner: {
        status: "change_topics_keep_testing",
        topPostsCount: 5,
        matchCount: 2,
        recommendation: "Rotate topics and run another 14-day test.",
      },
    });
  }
  if (url.includes("/api/profile")) {
    return jsonResponse(
      makeProfileResponse({ bio: "VP of synergy", avatarPath: "https://example.com/avatar.png" }),
    );
  }
  if (url.includes("/api/xapi/status")) return jsonResponse(makeXApiStatus());
  return jsonResponse(makeLiveSnapshot());
}

function mockEmptyVaultFetch(failMatrixOnce = false) {
  const failState = { matrix: failMatrixOnce };
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    if ((init?.method ?? "GET") !== "GET") {
      return Promise.resolve(jsonResponse({ error: "Simulated local write error" }, 500));
    }
    return Promise.resolve(resolveEmptyVaultGet(url, failState));
  });
}

async function runEmptyAndErrorVaultFlow() {
  mockEmptyVaultFetch(true);
  renderAppAtRoute("/vault");

  expect(await screen.findByText(/No interview sessions yet/iu)).toBeTruthy();
  expect(screen.getByText(/1-Question-at-a-Time Transcript/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Start Interview Session/iu }));
  expect(await screen.findByText(/Simulated local write error/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Copy Context Interview Prompt/iu }));
  const promptErr = await screen.findByText(/Could not generate prompt pack/iu);
  expect(promptErr.getAttribute("role")).toBe("alert");
  expect(promptErr.className).toContain("text-[#fcc2c7]");

  fireEvent.click(screen.getByRole("tab", { name: /Story Bank/iu }));
  expect(await screen.findByText(/No matching story cards yet/iu)).toBeTruthy();
  const storyTitle = screen.getByLabelText("Story Title");
  const storyForm = storyTitle.closest("form");
  if (storyForm !== null) fireEvent.submit(storyForm);
  expect(
    await screen.findByText(/Title, concrete detail, and only-I-know fact are required/iu),
  ).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /3-Topic Lock & Profile/iu }));
  expect(await screen.findByText(/No pinned 4-line intro recorded yet/iu)).toBeTruthy();
  expect(screen.getByText(/No published posts in SQLite yet/iu)).toBeTruthy();

  const fileInput = document.querySelector<HTMLInputElement>(
    '[data-slot="file-input"] input[type="file"]',
  );
  expect(fileInput).toBeTruthy();
  const file = new File(["img"], "face.png", { type: "image/png" });
  if (fileInput !== null) fireEvent.change(fileInput, { target: { files: [file] } });
  expect(await screen.findByText("face.png")).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: /Face bigger than background/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Bio states reader benefit/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /4-line intro pinned/iu }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Top 5 posts match the hook/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Run 2-Second Profile Scan/iu }));
  expect(await screen.findByText(/Simulated local write error/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /3×10 Matrix/iu }));
  expect(await screen.findByText(/Could not load 3×10 Discovery Matrix/iu)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText(/14-Day Sprint Complete — Rotate Topics/iu)).toBeTruthy();
  expect(screen.getByText(/Lock your 3 Topic Pillars first/iu)).toBeTruthy();
}

async function runVaultValidationAndTopicEditingFlow() {
  setupVaultLabMockFetch();
  renderAppAtRoute("/vault");

  expect(await screen.findByRole("heading", { name: "Founder Origin Interview" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Sharpen to Plain English/iu }));
  expect(
    await screen.findByText(/Write your rough or bilingual answer before sharpening/iu),
  ).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Append Turn/iu }));
  expect(await screen.findByText(/Enter a question or answer before adding a turn/iu)).toBeTruthy();

  fireEvent.click(screen.getByRole("tab", { name: /Story Bank/iu }));
  fireEvent.click(await screen.findByRole("button", { name: /Edit story Paid \$4,200/iu }));
  fireEvent.click(screen.getByRole("button", { name: /Cancel Edit/iu }));
  expect(screen.queryByRole("button", { name: /Cancel Edit/iu })).toBeNull();

  fireEvent.click(screen.getByRole("tab", { name: /3-Topic Lock & Profile/iu }));
  setFieldValue(await screen.findByLabelText("Pillar Slot 1"), "Only One Topic");
  setFieldValue(screen.getByLabelText("Pillar Slot 2"), "");
  setFieldValue(screen.getByLabelText("Pillar Slot 3"), "");
  expect(await screen.findByText(/One topic gets stale by week two/iu)).toBeTruthy();

  setFieldValue(screen.getByLabelText("Pillar Slot 1"), "");
  const topicsForm = screen.getByLabelText("Pillar Slot 1").closest("form");
  if (topicsForm !== null) fireEvent.submit(topicsForm);
  expect((await screen.findAllByText(/Lock at least 1 topic pillar/iu)).length).toBeGreaterThan(0);
}

describe("VaultWorkspace edge, empty, validation, and error states", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("renders empty states, avatar upload, profile checkboxes, and matrix retry recovery", async () => {
    await runEmptyAndErrorVaultFlow();
    expect(screen.getByText(/Lock your 3 Topic Pillars first/iu)).toBeTruthy();
  });

  it("validates empty interview turns, edit cancel, and empty topic pillar lock", async () => {
    await runVaultValidationAndTopicEditingFlow();
    expect(screen.getAllByText(/Lock at least 1 topic pillar/iu).length).toBeGreaterThan(0);
  });
});
