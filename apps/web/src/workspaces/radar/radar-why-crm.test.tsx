import { fireEvent, screen, within } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getActiveAgentEntries, renderAppAtRoute, setFieldValue } from "../../test/test-helpers";
import { setupRadarFetchMock } from "../../test/radar-mock";

const agent = createAgent();

function installClipboardMock() {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn<(text: string) => Promise<void>>().mockResolvedValue() },
    configurable: true,
  });
}

async function runWhyInboxQueueAndComposer() {
  const sprint = screen.getByTestId("why-reply-sprint-card");
  setFieldValue(within(sprint).getByLabelText("Commenter @Handle"), "@stranger_one");
  setFieldValue(within(sprint).getByLabelText("Their Comment"), "Nice chart!");
  fireEvent.click(within(sprint).getByRole("button", { name: "Add to Priority Queue" }));

  setFieldValue(within(sprint).getByLabelText("Commenter @Handle"), "@maya_ships");
  setFieldValue(within(sprint).getByLabelText("Their Comment"), "We saw this too?");
  fireEvent.click(
    within(sprint).getByRole("checkbox", { name: /Mutual follower \(4x priority/iu }),
  );
  fireEvent.click(within(sprint).getByRole("button", { name: "Add to Priority Queue" }));

  const queue = await within(sprint).findByTestId("reply-sprint-queue");
  expect(within(queue).getByTestId("mutual-priority-badge").textContent).toContain("4x Mutual");
  const answerButtons = within(queue).getAllByRole("button", { name: /Answer with/iu });
  fireEvent.click(answerButtons[0]!);

  const composer = screen.getByTestId("why-reply-composer");
  setFieldValue(within(composer).getByLabelText(/Your Reply/iu), "Thanks!");
  fireEvent.click(within(composer).getByRole("button", { name: "Log Human Reply" }));
  expect(await within(composer).findByText(/closes the conversation door/iu)).toBeTruthy();

  setFieldValue(within(composer).getByLabelText(/Your Reply/iu), "");
  fireEvent.click(within(composer).getByRole("button", { name: "Why?" }));
  fireEvent.click(within(composer).getByRole("button", { name: "Copy Reply" }));
  fireEvent.click(within(composer).getByRole("button", { name: "Log Human Reply" }));
  expect(await within(composer).findByText(/Logged human reply to @maya_ships/iu)).toBeTruthy();
}

async function runCriticOverrideAndMuteChecks(triage: HTMLElement) {
  setFieldValue(within(triage).getByLabelText("Critic @Handle"), "@override_reader");
  setFieldValue(
    within(triage).getByLabelText("Critical / Negative Comment"),
    "Actually you missed Poland too.",
  );
  fireEvent.click(within(triage).getByRole("button", { name: "Classify Critic" }));
  await within(triage).findByTestId("critic-triage-verdict");
  fireEvent.click(within(triage).getByRole("button", { name: /Override: Answer as Funny/iu }));
  setFieldValue(
    within(triage).getByLabelText("Your Witty Human Reply"),
    "Fair hit — adding Poland to V2 tonight.",
  );
  fireEvent.click(within(triage).getByRole("button", { name: "Log Funny Reply" }));
  expect(await within(triage).findByText(/Logged funny critic exchange/iu)).toBeTruthy();

  setFieldValue(within(triage).getByLabelText("Critic @Handle"), "@troll_99");
  setFieldValue(within(triage).getByLabelText("Critical / Negative Comment"), "trash");
  fireEvent.click(within(triage).getByRole("checkbox", { name: /Mark abusive/iu }));
  fireEvent.click(within(triage).getByRole("button", { name: "Classify Critic" }));
  await within(triage).findByTestId("critic-triage-verdict");
  fireEvent.click(within(triage).getByRole("button", { name: "Log Mute (Troll)" }));
  expect(await within(triage).findByText(/Logged troll mute/iu)).toBeTruthy();

  fireEvent.click(within(triage).getByRole("button", { name: "Muted" }));
  expect(within(triage).getByTestId("critic-triage-log").textContent).toContain("@troll_99");
}

async function runCriticTriageChecks() {
  const triage = screen.getByTestId("critic-triage-card");
  setFieldValue(within(triage).getByLabelText("Critic @Handle"), "@funny_person");
  setFieldValue(
    within(triage).getByLabelText("Critical / Negative Comment"),
    "bro really called me out lmao 😂",
  );
  fireEvent.click(within(triage).getByRole("button", { name: "Classify Critic" }));
  expect(await within(triage).findByTestId("critic-triage-verdict")).toBeTruthy();
  setFieldValue(
    within(triage).getByLabelText("Your Witty Human Reply"),
    "Guilty as charged — what gave it away?",
  );
  fireEvent.click(within(triage).getByRole("button", { name: "Copy Reply" }));
  fireEvent.click(within(triage).getByRole("button", { name: "Log Funny Reply" }));
  expect(await within(triage).findByText(/Logged funny critic exchange/iu)).toBeTruthy();

  setFieldValue(within(triage).getByLabelText("Critic @Handle"), "@precise_reader");
  setFieldValue(
    within(triage).getByLabelText("Critical / Negative Comment"),
    "Actually you forgot Germany in this dataset.",
  );
  fireEvent.click(within(triage).getByRole("button", { name: "Classify Critic" }));
  await within(triage).findByTestId("critic-triage-verdict");
  expect(within(triage).getByRole("button", { name: /Override: Answer as Funny/iu })).toBeTruthy();
  fireEvent.click(within(triage).getByRole("button", { name: /Send Precise Objection to V2/iu }));
  expect(await within(triage).findByText(/Sent precise objection to V2 backlog/iu)).toBeTruthy();
  expect(screen.getByTestId("radar-guardrail-bar").textContent).toContain("1 / 80");

  await runCriticOverrideAndMuteChecks(triage);
}

async function runTargetsAndCrmChecks() {
  const targets = screen.getByTestId("daily-5-targets-card");
  fireEvent.click(within(targets).getByRole("button", { name: "Reply" }));

  const crm = screen.getByTestId("audience-crm-card");
  fireEvent.click(within(crm).getByRole("button", { name: "Show All People" }));
  expect(within(crm).getByTestId("audience-crm-list").textContent).toContain("@dan_metrics");
  const allDmButtons = within(crm).getAllByRole("button", { name: "Log Zero-Pitch Check-In" });
  fireEvent.click(allDmButtons[1]!);
  expect(
    await within(crm).findByText(/Logged weekly zero-pitch check-in with @dan_metrics/iu),
  ).toBeTruthy();
  expect(screen.getByTestId("weekly-regulars-progress").textContent).toContain("0 / 3");
  fireEvent.click(within(crm).getByRole("button", { name: "Show Regulars Only" }));

  fireEvent.click(within(crm).getByRole("button", { name: "Copy Zero-Pitch DM" }));
  fireEvent.click(within(crm).getByRole("button", { name: "Log Zero-Pitch Check-In" }));
  expect(
    await within(crm).findByText(/Logged weekly zero-pitch check-in with @maya_ships/iu),
  ).toBeTruthy();

  setFieldValue(within(crm).getByLabelText("Person @Handle"), "@new_regular");
  setFieldValue(within(crm).getByLabelText("What They Are Building"), "Open-source SQLite UI");
  fireEvent.click(within(crm).getByRole("button", { name: "Save to Audience CRM" }));
  expect(await within(crm).findByText(/Saved @new_regular to your Audience CRM/iu)).toBeTruthy();
}

describe("RadarWorkspace Tab 3 (Why? Inbox, Critic Triage, CRM)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    installClipboardMock();
  });
  afterEach(() => vi.restoreAllMocks());

  it("handles Why? Inbox mutual priority and Receptionist-Reply Linter", async () => {
    setupRadarFetchMock({ withActiveAudition: true, withPublishedPost: true });
    renderAppAtRoute("/radar");

    fireEvent.click(await screen.findByRole("tab", { name: /Why\?.*Inbox/iu }));
    await runWhyInboxQueueAndComposer();
    expect(await screen.findByText(/Logged human reply to @maya_ships/iu)).toBeTruthy();
  }, 15_000);

  it("handles Daily 5 Targets and Weekly 3-Regulars Audience CRM", async () => {
    setupRadarFetchMock({ withActiveAudition: true, withPublishedPost: true });
    renderAppAtRoute("/radar");

    fireEvent.click(await screen.findByRole("tab", { name: /Why\?.*Inbox/iu }));
    await runTargetsAndCrmChecks();
    expect(screen.getByTestId("weekly-regulars-progress").textContent).toContain("1 / 3");
  }, 15_000);

  it("handles 3-Bucket Critic Triage, Funny override, and excludes precise/mute from daily cap", async () => {
    setupRadarFetchMock({ withActiveAudition: true, withPublishedPost: true });
    renderAppAtRoute("/radar");

    fireEvent.click(await screen.findByRole("tab", { name: /Why\?.*Inbox/iu }));
    await runCriticTriageChecks();
    expect(
      await within(screen.getByTestId("radar-guardrail-bar")).findByText("2 / 80"),
    ).toBeTruthy();
  }, 15_000);
});

describe("RadarWorkspace X API ON replies sync & guardrails", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    installClipboardMock();
  });
  afterEach(() => vi.restoreAllMocks());

  it("supports X API ON replies sync, 80/day friction lock, and burst pace guard", async () => {
    setupRadarFetchMock({
      xApiEnabled: true,
      initialReplyCount: 80,
      initialCapStatus: "friction",
      isSuspiciousBurst: true,
    });
    renderAppAtRoute("/radar");

    const bar = await screen.findByTestId("radar-guardrail-bar");
    expect(bar.textContent).toContain("80 / 80");
    expect(bar.textContent).toContain("Burst (8 in 2m)");

    fireEvent.click(await screen.findByRole("tab", { name: /Why\?.*Inbox/iu }));
    const syncBar = screen.getByTestId("xapi-replies-sync-bar");
    fireEvent.click(within(syncBar).getByRole("button", { name: "Preview 1-Call Estimate" }));
    expect(await within(syncBar).findByText(/1 billable call/iu)).toBeTruthy();
    fireEvent.click(within(syncBar).getByRole("button", { name: "Fetch Replies" }));
    expect(await within(syncBar).findByText(/Fetched 1 replies/iu)).toBeTruthy();
    const syncedQueue = await screen.findByTestId("reply-sprint-queue");
    expect(within(syncedQueue).getByTestId("mutual-priority-badge").textContent).toContain(
      "4x Mutual Priority (20 vs 5)",
    );
    fireEvent.click(within(syncedQueue).getByRole("button", { name: /Answer with/iu }));

    const composer = screen.getByTestId("why-reply-composer");
    expect(within(composer).getByText(/4x Mutual \(20 vs 5\)/iu)).toBeTruthy();
    setFieldValue(within(composer).getByLabelText("Target @Handle"), "@maya_ships");
    setFieldValue(within(composer).getByLabelText(/Your Reply/iu), "What changed after week 2?");
    fireEvent.click(within(composer).getByRole("button", { name: "Log Human Reply" }));
    expect(await within(composer).findByText(/Confirm the 80\/day cap notice/iu)).toBeTruthy();

    fireEvent.click(
      within(composer).getByRole("checkbox", { name: /I understand I am past the 80\/day cap/iu }),
    );
    fireEvent.click(within(composer).getByRole("button", { name: "Log Human Reply" }));
    expect(await within(composer).findByText(/Logged human reply to @maya_ships/iu)).toBeTruthy();
  });
});

describe("RadarWorkspace agent readiness", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("exposes named ui-sdk controls across RadarWorkspace for createAgent()", async () => {
    setupRadarFetchMock();
    renderAppAtRoute("/radar");
    expect(await screen.findByTestId("quote-coach-card")).toBeTruthy();

    const entries = getActiveAgentEntries(agent);
    expect(entries.length).toBeGreaterThan(5);
    expect(entries.every((entry) => Boolean(entry.label))).toBe(true);
    const labels = entries.map((entry) => entry.label);
    expect(labels).toContain("Run 6-Point Preflight");
    expect(labels).toContain("Source X Post URL");

    const result = await agent.act({
      steps: [
        { ref: "Source X Post URL", action: "setValue", args: ["https://x.com/a/status/555555"] },
        { ref: "Source Post Age (minutes)", action: "setValue", args: ["25"] },
      ],
    });
    expect(result.ok).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>("Source X Post URL").value).toBe(
      "https://x.com/a/status/555555",
    );
  });
});
