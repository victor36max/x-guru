import {
  X_UNDER_THE_HOOD_URL,
  evaluateMutualCircle,
  scanBioAndPinnedLinks,
  selectWeeklyTopBookmarkedPosts,
} from "@x-guru/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AskAgentProvider,
  getAgentUiBridgeSnapshot,
  promoteReplyToStudio,
  resetAgentUiBridgeStore,
  useAskAgent,
} from "../lib";
import {
  CircleOfFiftyCard,
  PostsBeforeRepliesNudge,
  UnderTheHoodLinkBanner,
  WeeklyTopBookmarksCard,
} from "./algorithm-guardrail-cards";

afterEach(() => {
  resetAgentUiBridgeStore();
  vi.restoreAllMocks();
});

function QueuedPromptProbe() {
  const { open, queuedRequest } = useAskAgent();
  return (
    <div data-testid="ask-agent-probe">
      {open ? `open:${queuedRequest?.prompt ?? ""}` : "closed"}
    </div>
  );
}

describe("ENG-25 Web Guardrail Cards — Links & Reply Promoter", () => {
  it("renders Under the Hood link and flags pinned-post bad-link risk", () => {
    const clean = scanBioAndPinnedLinks({ bioText: "Daily builder notes" });
    const { rerender } = render(<UnderTheHoodLinkBanner linkScan={clean} surface="porcelain" />);
    expect(screen.getByTestId("open-under-the-hood-link").getAttribute("href")).toBe(
      X_UNDER_THE_HOOD_URL,
    );
    expect(screen.getByText(/No raw external links or shorteners detected/iu)).toBeTruthy();

    rerender(
      <UnderTheHoodLinkBanner
        linkScan={scanBioAndPinnedLinks({ bioText: "Check https://example.com" })}
        surface="porcelain"
      />,
    );
    expect(screen.getByText(/Bio External Link \/ Shortener Detected/iu)).toBeTruthy();

    rerender(
      <UnderTheHoodLinkBanner
        linkScan={scanBioAndPinnedLinks({ pinnedPostText: "Visit https://bit.ly/promo" })}
        surface="enamel"
      />,
    );
    expect(screen.getByText(/1-Week Account Label Warning/iu)).toBeTruthy();
  });

  it("renders PostsBeforeRepliesNudge and promotes reply text into Studio Composer", () => {
    render(<PostsBeforeRepliesNudge />);
    expect(screen.getByText(/Write your posts before opening replies/iu)).toBeTruthy();
    expect(promoteReplyToStudio("   ")).toBe(false);
    expect(promoteReplyToStudio("Most SQLite issues vanish once WAL mode is enabled.")).toBe(true);
    const snap = getAgentUiBridgeSnapshot();
    expect(snap.pendingNavigation?.route).toBe("/studio");
    expect(snap.pendingStudioStages.at(-1)?.payload.content).toContain("WAL mode");
  });
});

describe("ENG-25 Web Guardrail Cards — Circle of 50 & Top 3 Bookmarks", () => {
  it("renders CircleOfFiftyCard with enamel contrast, .tnum counts, and low-density warning", () => {
    const circle = evaluateMutualCircle({
      mutualCount: 14,
      followingCount: 140,
      activeWeeklyMutuals: 6,
    });
    const { rerender } = render(<CircleOfFiftyCard mutualCircle={circle} surface="enamel" />);
    const heading = screen.getByRole("heading", { name: /Circle of 50 Mutuals \(14 \/ 50\)/iu });
    expect(heading.className).toContain("tnum");
    expect(screen.getByText(/6 weekly-active mutuals/iu).className).toContain("tnum");
    expect(screen.getByText("Circle of 50 Progress").className).toContain("text-[#dbe4f5]");
    expect(screen.getByText("14 / 50 mutuals").className).toContain("text-[#f8fafc]");
    expect(screen.getByTestId("low-mutual-density-warning")).toBeTruthy();

    rerender(<CircleOfFiftyCard mutualCircle={circle} surface="porcelain" />);
    expect(screen.getByText("Circle of 50 Progress").className).toContain("text-[#0f172a]");
  });

  it("renders WeeklyTopBookmarksCard and opens Ask Agent with top 3 prompt", () => {
    const nowMs = Date.UTC(2026, 11, 27, 12, 0, 0);
    const topBookmarks = selectWeeklyTopBookmarkedPosts(
      [
        {
          id: "bm-1",
          body: "7 SQLite settings every local-first app needs",
          bookmarks: 42,
          views: 4_100,
          likes: 50,
          publishedAt: new Date(nowMs - 2 * 86_400_000).toISOString(),
        },
      ],
      nowMs,
    );
    render(
      <AskAgentProvider>
        <WeeklyTopBookmarksCard topBookmarks={topBookmarks} workspace="today" />
        <QueuedPromptProbe />
      </AskAgentProvider>,
    );
    expect(screen.getByText(/Top 3 Bookmarked Posts \(Last 7 Days\)/iu)).toBeTruthy();
    fireEvent.click(screen.getByTestId("top-bookmarks-ask-agent-btn"));
    expect(screen.getByTestId("ask-agent-probe").textContent).toContain("7 SQLite settings");
  });
});
