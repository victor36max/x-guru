import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupRadarFetchMock } from "../../test/radar-mock";
import { renderAppAtRoute, setFieldValue } from "../../test/test-helpers";

function installClipboardMock() {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn<(text: string) => Promise<void>>().mockResolvedValue() },
    configurable: true,
  });
}

async function exerciseQuoteAndTrackerEdgeBranches() {
  const coach = screen.getByTestId("quote-coach-card");
  fireEvent.click(within(coach).getByRole("button", { name: "Copy Quote" }));
  expect(await within(coach).findByText(/Write your quote text before copying/iu)).toBeTruthy();
  fireEvent.click(within(coach).getByRole("button", { name: "Save to Tracker" }));
  expect(await within(coach).findByText(/Write your quote text before saving/iu)).toBeTruthy();

  setFieldValue(within(coach).getByLabelText(/Current Views/iu), "5100");
  setFieldValue(within(coach).getByLabelText(/Topic \(with pulse\)/iu), "cars");
  setFieldValue(within(coach).getByLabelText(/Source Post Text/iu), "Original post context");
  fireEvent.click(
    within(coach).getByRole("checkbox", { name: /Source post is actively climbing/iu }),
  );
  fireEvent.click(
    within(coach).getByRole("checkbox", { name: /I can stay for the first 20 replies/iu }),
  );

  const tracker = screen.getByTestId("first-20-tracker");
  fireEvent.click(within(tracker).getByRole("button", { name: "Copy Reply" }));
  expect(await within(tracker).findByText(/Write your reply first/iu)).toBeTruthy();
  fireEvent.click(within(tracker).getByRole("button", { name: /Log Human Reply/iu }));
  expect(await within(tracker).findByText(/Enter the replier's @handle/iu)).toBeTruthy();

  fireEvent.click(within(tracker).getByRole("button", { name: "Why?" }));
  fireEvent.click(within(tracker).getByRole("button", { name: "Copy Reply" }));
  expect(await within(tracker).findByText(/Copied human reply/iu)).toBeTruthy();

  const selfQuote = screen.getByTestId("next-day-self-quote-card");
  fireEvent.click(within(selfQuote).getByRole("button", { name: "Copy Self-Quote" }));
  expect(await within(selfQuote).findByText(/Write the thing you left out/iu)).toBeTruthy();
}

async function exerciseStrangerRoomEdgeBranches() {
  fireEvent.click(screen.getByRole("tab", { name: /Stranger Rooms/iu }));
  const flow = screen.getByTestId("stranger-room-flow");
  setFieldValue(within(flow).getByLabelText(/Intro Thread/iu), "https://x.com/a/status/999999");
  setFieldValue(within(flow).getByLabelText(/What They Actually Wrote/iu), "Shipping local tools");
  fireEvent.click(within(flow).getByRole("checkbox", { name: /Step 2 complete/iu }));
  fireEvent.click(within(flow).getByRole("checkbox", { name: /Step 3 complete/iu }));

  fireEvent.click(within(flow).getByRole("button", { name: "Log Stranger-Room Reply" }));
  expect(await within(flow).findByText(/Enter the stranger's @handle/iu)).toBeTruthy();

  setFieldValue(within(flow).getByLabelText("Stranger @Handle"), "@builder_z");
  fireEvent.click(within(flow).getByRole("button", { name: "Copy Reply" }));
  expect(
    await within(flow).findByText(/Write your standalone reply before copying/iu),
  ).toBeTruthy();
  fireEvent.click(within(flow).getByRole("button", { name: "Log Stranger-Room Reply" }));
  expect(await within(flow).findByText(/Write one specific question/iu)).toBeTruthy();

  fireEvent.click(within(flow).getByRole("button", { name: "Why?" }));
  fireEvent.click(within(flow).getByRole("checkbox", { name: /Mutual follower/iu }));
  fireEvent.click(within(flow).getByRole("button", { name: "Copy Reply" }));
  expect(await within(flow).findByText(/Copied Stranger-Room reply/iu)).toBeTruthy();

  const launcher = screen.getByTestId("lets-connect-launcher");
  setFieldValue(within(launcher).getByLabelText(/Post Draft/iu), "");
  fireEvent.click(within(launcher).getByRole("button", { name: "Copy Post" }));
  expect(await within(launcher).findByText(/Write your "Let's Connect" post first/iu)).toBeTruthy();
  fireEvent.click(within(launcher).getByRole("button", { name: "Save Post" }));
  expect(
    await within(launcher).findByText(/Write your "Let's Connect" post before saving/iu),
  ).toBeTruthy();

  const responders = screen.getByTestId("unanswered-responders-card");
  fireEvent.click(within(responders).getByRole("button", { name: "Add Responder" }));
  expect(await within(responders).findByText(/Enter the responder's @handle/iu)).toBeTruthy();
  setFieldValue(within(responders).getByLabelText("Responder @Handle"), "@jane_ok");
  fireEvent.click(within(responders).getByRole("button", { name: "Add Responder" }));
  fireEvent.click(within(responders).getByRole("checkbox", { name: /@jane_ok/iu }));
  expect(screen.getByTestId("unanswered-count").textContent).toContain("0 open");
}

async function exerciseWhyAndCrmEdgeBranches() {
  fireEvent.click(screen.getByRole("tab", { name: /Why\?.*Inbox/iu }));
  const syncBar = screen.getByTestId("xapi-replies-sync-bar");
  setFieldValue(within(syncBar).getByLabelText(/Post URL or Conversation ID/iu), "");
  fireEvent.click(within(syncBar).getByRole("button", { name: "Preview 1-Call Estimate" }));
  expect(await within(syncBar).findByText(/Enter a post URL or X conversation ID/iu)).toBeTruthy();
  fireEvent.click(within(syncBar).getByRole("button", { name: "Fetch Replies" }));

  const sprint = screen.getByTestId("why-reply-sprint-card");
  fireEvent.click(within(sprint).getByRole("button", { name: "Add to Priority Queue" }));

  const composer = screen.getByTestId("why-reply-composer");
  fireEvent.click(within(composer).getByRole("button", { name: "Copy Reply" }));
  expect(await within(composer).findByText(/Write your human reply before copying/iu)).toBeTruthy();
  fireEvent.click(within(composer).getByRole("button", { name: "Log Human Reply" }));
  expect(await within(composer).findByText(/Enter a target @handle/iu)).toBeTruthy();

  const triage = screen.getByTestId("critic-triage-card");
  fireEvent.click(within(triage).getByRole("button", { name: "Classify Critic" }));
  expect(
    await within(triage).findByText(/Paste the critic comment before classifying/iu),
  ).toBeTruthy();

  const crm = screen.getByTestId("audience-crm-card");
  fireEvent.click(within(crm).getByRole("checkbox", { name: /Mutual follower \(4x\)/iu }));
  fireEvent.click(within(crm).getByRole("checkbox", { name: /Daily 5-Reply target/iu }));
  fireEvent.click(within(crm).getByRole("button", { name: "Save to Audience CRM" }));
  expect(await within(crm).findByText(/Enter a @handle to add/iu)).toBeTruthy();
}

describe("RadarWorkspace validation & guardrail edge branches", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    installClipboardMock();
  });
  afterEach(() => vi.restoreAllMocks());

  it("validates empty forms, checkboxes, copy guards, and friction branches across all 3 tabs", async () => {
    setupRadarFetchMock({
      xApiEnabled: true,
      initialReplyCount: 65,
      initialCapStatus: "amber",
      withPublishedPost: false,
    });
    renderAppAtRoute("/radar");
    expect(await screen.findByTestId("quote-coach-card")).toBeTruthy();

    await exerciseQuoteAndTrackerEdgeBranches();
    await exerciseStrangerRoomEdgeBranches();
    await exerciseWhyAndCrmEdgeBranches();
  });
});
