import { DAY_MS, evaluateMutualCircle } from "@x-guru/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AskAgentProvider } from "../lib";
import { renderAppAtRoute, renderWithQuery } from "../test/test-helpers";
import { makeSamplePost } from "../test/vault-lab-fixtures";
import { setupVaultLabMockFetch } from "../test/vault-lab-mocks";
import { LabResurrectionSection } from "../workspaces/lab/lab-resurrection-section";
import { buildSyncedSnapshot } from "./onboarding-gate-helpers";
import { OnboardingSnapshotCard } from "./onboarding-snapshot-card";

const PINNED_SYNC_FIXTURE = {
  profile: {
    id: "u-9",
    username: "pinned_demo",
    name: "Pinned Demo",
    description: "Daily notes for solo builders.",
    profileImageUrl: null,
    pinnedTweetId: "tw-pinned-42",
    followersCount: 85,
    followingCount: 90,
    tweetCount: 10,
    verified: true,
    verifiedType: "blue",
  },
  importedPosts: {
    parsedCount: 1,
    importedCount: 1,
    updatedCount: 0,
    skippedRepliesCount: 0,
    posts: [
      {
        id: "local-42",
        xPostId: "tw-pinned-42",
        body: "My pinned guide: https://t.co/badlink42",
        views: 300,
        likes: 15,
        replies: 2,
        bookmarks: 4,
        publishedAt: "2026-12-25T10:00:00.000Z",
      },
    ],
  },
};

describe("ENG-25 Rework — Vault mutual density & X-synced pinned post scan", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("avoids false low-mutual-density alerts and scans X-synced pinnedPostId in Vault", async () => {
    const { state } = setupVaultLabMockFetch({
      profileOverrides: {
        followingCount: 150,
        pinnedPostId: "x-pin-777",
        bio: "Sharing daily charts and notes for builders.",
      },
    });
    state.profileResp = {
      ...state.profileResp,
      mutualCircle: evaluateMutualCircle({ mutualCount: 60, followingCount: 150 }),
    };
    state.posts = [
      makeSamplePost({
        id: "local-pin-1",
        xPostId: "x-pin-777",
        body: "Start here: https://bit.ly/pinned-trap",
      }),
    ];
    renderAppAtRoute("/vault");
    fireEvent.click(await screen.findByRole("tab", { name: /3-Topic Lock & Profile/iu }));
    const banner = await screen.findByTestId("under-the-hood-link-banner");
    expect(banner.textContent).toContain("Pinned-Post Bad-Link Risk");
    expect(screen.queryByTestId("profile-mutual-density-warning")).toBeNull();
  });
});

describe("ENG-25 Rework — Vault serverPinnedPostText fallback", () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it("uses serverPinnedPostText and flags true low mutual density before Scan", async () => {
    const { state } = setupVaultLabMockFetch({
      profileOverrides: {
        followingCount: 150,
        pinnedPostId: "x-older-pin",
        bio: "Sharing daily charts and notes for builders.",
      },
    });
    state.profileResp = {
      ...state.profileResp,
      mutualCircle: evaluateMutualCircle({ mutualCount: 8, followingCount: 150 }),
      pinnedPostText: "Check https://ow.gl/older-pin",
    };
    state.posts = [];
    renderAppAtRoute("/vault");
    fireEvent.click(await screen.findByRole("tab", { name: /3-Topic Lock & Profile/iu }));
    expect((await screen.findByTestId("profile-mutual-density-warning")).textContent).toContain(
      "Low mutual density",
    );
    expect(screen.getByTestId("under-the-hood-link-banner").textContent).toContain(
      "Pinned-Post Bad-Link Risk",
    );
  });
});

describe("ENG-25 Rework — Onboarding pinned scan & Resurrection .tnum", () => {
  it("resolves pinnedPostText from synced posts and flags pinned-post links in OnboardingSnapshotCard", () => {
    const snapshot = buildSyncedSnapshot(PINNED_SYNC_FIXTURE);
    expect(snapshot.pinnedPostText).toContain("https://t.co/badlink42");
    render(
      <OnboardingSnapshotCard
        onContinueStep2={() => {}}
        onEditCredentials={() => {}}
        onEnterCockpit={() => {}}
        snapshot={snapshot}
      />,
    );
    expect(screen.getByTestId("under-the-hood-link-banner").textContent).toContain(
      "Pinned-Post Bad-Link Risk",
    );
  });

  it("renders tabular numerals (.tnum) on Resurrection cooldown days-left pill", () => {
    const nowMs = Date.UTC(2026, 11, 27, 12, 0, 0);
    const coolingPost = makeSamplePost({
      id: "cool-1",
      views: 420,
      gatePassed: true,
      publishedAt: new Date(nowMs - 10 * DAY_MS).toISOString(),
      retryCount: 1,
      nextRetryAt: new Date(nowMs + 4 * DAY_MS).toISOString(),
    });
    renderWithQuery(
      <AskAgentProvider>
        <LabResurrectionSection candidates={[coolingPost]} nowMs={nowMs} />
      </AskAgentProvider>,
    );
    const pill = screen.getByText(/7d cooldown · 4d left/iu);
    expect(pill.className).toContain("tnum");
  });
});
