import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildTrayMenuModel,
  formatMenuBarTitle,
  formatMenuBarTooltip,
  formatRemainingCompact,
  formatReplyCapBadge,
  pickPrimaryAudition,
} from "./hud-format.js";
import { asUnpackedAsarPath, resolveDesktopPaths } from "./paths.js";
import { renderQuickCaptureHtml } from "./quick-capture-html.js";
import { createSprintTimer } from "./sprint-timer.js";
import { createTrayIconDataUrl, createTrayIconPngBuffer } from "./tray-icon.js";
import type { ActiveSprintTimerState, DesktopAuditionItem, DesktopLiveState } from "./types.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

function makeAudition(postId: string, auditionEndsAt: string, views: number): DesktopAuditionItem {
  return {
    postId,
    bodyPreview: `Preview ${postId}`,
    publishedAt: "2026-12-27T09:00:00.000Z",
    auditionEndsAt,
    views,
    audition: {
      state: "active",
      eligible: true,
      targetFeedPosition: 16,
      ageHours: 1,
      remainingWindowMs: 60_000,
      remainingViewsToCap: Math.max(0, 200 - views),
      likeToViewRate: 0.1,
      checks: {
        isOriginal: true,
        isSmallAccount: true,
        isWithinWindow: true,
        isUnderViewCap: views < 200,
      },
    },
  };
}

function makeLiveState(overrides?: Partial<DesktopLiveState>): DesktopLiveState {
  return {
    snapshot: {
      timestamp: "2026-12-27T10:00:00.000Z",
      xApiEnabled: false,
      activeAuditions: [],
      breakoutAlerts: [],
      dailyReplyCap: { replyDate: "2026-12-27", count: 14, capStatus: "ok" },
      expiredScratchCount: 0,
    },
    sprint: {
      sprintDate: "2026-12-27",
      block1Completed: false,
      block2Completed: false,
      block3Completed: false,
      tomorrowLinesCount: 1,
      offlineAnchorCompleted: false,
    },
    offlineAnchor: "Walk with family after dinner",
    spacedQueue: [],
    ...overrides,
  };
}

function makeActiveHudFixture() {
  return makeLiveState({
    snapshot: {
      timestamp: "2026-12-27T10:00:00.000Z",
      xApiEnabled: true,
      activeAuditions: [
        makeAudition("p-invalid", "not-a-date", 10),
        makeAudition("p-later", "2026-12-27T11:45:00.000Z", 40),
        makeAudition("p-soon", "2026-12-27T10:42:00.000Z", 118),
        makeAudition("p-expired", "2026-12-27T09:00:00.000Z", 90),
      ],
      breakoutAlerts: [
        {
          postId: "p-v2",
          triggered: true,
          multiplier: 8,
          rollingMedianViews: 150,
          elapsedHours: 3,
          urgency: "immediate_same_day",
          sameDayDeadlineMs: Date.parse("2026-12-27T22:00:00.000Z"),
          steps: [],
        },
      ],
      dailyReplyCap: { replyDate: "2026-12-27", count: 68, capStatus: "amber" },
      expiredScratchCount: 0,
    },
  });
}

const IDLE_SPRINT: ActiveSprintTimerState = {
  active: false,
  blockNumber: 1,
  endsAtMs: null,
  remainingMs: 0,
  completedBlocks: [],
};

describe("HUD compact badges & active audition", () => {
  it("formats compact durations and reply cap badges across ok, amber, and friction", () => {
    expect(formatRemainingCompact(0)).toBe("0m");
    expect(formatRemainingCompact(-5000)).toBe("0m");
    expect(formatRemainingCompact(45_000)).toBe("45s");
    expect(formatRemainingCompact(12 * 60_000 + 5_000)).toBe("12m05s");
    expect(formatRemainingCompact(102 * 60_000)).toBe("1h42m");
    expect(formatReplyCapBadge(14, "ok")).toBe("14/80");
    expect(formatReplyCapBadge(68, "amber")).toBe("68/80 !");
    expect(formatReplyCapBadge(80, "friction")).toBe("80/80 CAP");
  });

  it("picks soonest active audition and formats active HUD title, tooltip, and tray menu", () => {
    const nowMs = Date.parse("2026-12-27T10:00:00.000Z");
    const state = makeActiveHudFixture();
    const sprint: ActiveSprintTimerState = {
      active: true,
      blockNumber: 2,
      endsAtMs: nowMs + 15 * 60_000,
      remainingMs: 15 * 60_000,
      completedBlocks: [1],
    };

    expect(pickPrimaryAudition(state.snapshot.activeAuditions, nowMs)?.item.postId).toBe("p-soon");
    expect(formatMenuBarTitle(null, IDLE_SPRINT, nowMs)).toBe("0/80");
    expect(formatMenuBarTitle(state, sprint, nowMs)).toBe("2h 42m00s · B2 15m00s · 68/80 !");

    const tooltip = formatMenuBarTooltip(state, sprint, nowMs);
    expect(tooltip).toContain("2h Audition: 42m00s left · 118/200 views");
    expect(tooltip).toContain("Replies today: 68/80 (Approaching cap)");
    expect(tooltip).toContain("Sprint Block 2: 15m00s remaining");
    expect(tooltip).toContain("V2 Breakout: 1 post(s) >= 5x median");
    expect(tooltip).toContain("X API: ON (Manual Sync)");
    expect(buildTrayMenuModel(state, sprint, nowMs).some((i) => i.id === "sprint-stop")).toBe(true);
  });
});

describe("HUD idle state & sprint timer", () => {
  it("formats idle tooltip, friction reply cap, and idle tray menu", () => {
    const nowMs = Date.parse("2026-12-27T10:00:00.000Z");
    expect(formatMenuBarTooltip(null, IDLE_SPRINT, nowMs)).toContain("Connecting");

    const frictionState = makeLiveState({
      snapshot: {
        ...makeLiveState().snapshot,
        dailyReplyCap: { replyDate: "2026-12-27", count: 80, capStatus: "friction" },
      },
    });
    const idleTooltip = formatMenuBarTooltip(frictionState, IDLE_SPRINT, nowMs);
    expect(idleTooltip).toContain("Friction lock");
    expect(idleTooltip).toContain("X API: OFF (Local Mode)");
    expect(
      buildTrayMenuModel(null, IDLE_SPRINT, nowMs).some((i) => i.id === "sprint-start-1"),
    ).toBe(true);
  });

  it("tracks 20/20/20 sprint timer blocks and fires 60-min completion", () => {
    let clock = 1_000_000;
    const events: {
      readonly blockNumber: 1 | 2 | 3;
      readonly completedBlocks: readonly (1 | 2 | 3)[];
      readonly allSixtyMinutesDone: boolean;
    }[] = [];
    const timer = createSprintTimer({
      blockDurationMs: 20_000,
      now: () => clock,
      onBlockComplete: vi.fn<(ev: (typeof events)[number]) => void>((ev) => {
        events.push(ev);
      }),
    });

    expect(timer.startBlock(1).remainingMs).toBe(20_000);
    clock += 10_000;
    expect(timer.tick().remainingMs).toBe(10_000);
    clock += 10_000;
    expect(timer.tick().completedBlocks).toStrictEqual([1]);
    timer.syncCompletedBlocks([2]);
    timer.startBlock(3);
    expect(timer.stop().active).toBe(false);
    timer.startBlock(3);
    clock += 20_000;
    expect(timer.tick().completedBlocks).toStrictEqual([1, 2, 3]);
    expect(events[1]?.allSixtyMinutesDone).toBe(true);
    expect(timer.getState().completedBlocks).toStrictEqual([1, 2, 3]);
  });
});

describe("Tray icon, paths, and Quick-Capture HTML", () => {
  it("generates monochrome PNG tray icon and Midnight Transit Quick-Capture HTML", () => {
    const png = createTrayIconPngBuffer(18);
    expect(png.subarray(0, 8)).toStrictEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(createTrayIconDataUrl(24).startsWith("data:image/png;base64,")).toBe(true);

    const html = renderQuickCaptureHtml();
    expect(html).toContain("#0b1230");
    expect(html).toContain("Tomorrow's 3 Lines");
    expect(html).toContain("Story Bank");
    expect(html).toContain("No Drafts");
  });

  it("resolves desktop paths for dev, packaged ASAR, and env overrides", () => {
    expect(asUnpackedAsarPath("/Apps/X-Guru.app/Contents/Resources/app.asar/node_modules")).toBe(
      "/Apps/X-Guru.app/Contents/Resources/app.asar.unpacked/node_modules",
    );
    const root = mkdtempSync(join(tmpdir(), "xguru-paths-"));
    tempDirs.push(root);
    const customWeb = join(root, "custom-web");
    const customMig = join(root, "custom-migrations");
    const resources = join(root, "resources");
    mkdirSync(customWeb, { recursive: true });
    mkdirSync(join(customMig, "meta"), { recursive: true });
    writeFileSync(join(customMig, "meta", "_journal.json"), "{}", "utf8");
    mkdirSync(join(resources, "web-dist"), { recursive: true });
    mkdirSync(join(resources, "migrations", "meta"), { recursive: true });
    writeFileSync(join(resources, "migrations", "meta", "_journal.json"), "{}", "utf8");

    const envPaths = resolveDesktopPaths({
      currentDir: root,
      env: {
        XGURU_DATA_DIR: join(root, "data"),
        XGURU_WEB_DIST_DIR: customWeb,
        XGURU_MIGRATIONS_DIR: customMig,
      },
    });
    expect(envPaths.webDistDir).toBe(customWeb);
    expect(envPaths.migrationsFolder).toBe(customMig);

    const pkgPaths = resolveDesktopPaths({
      currentDir: root,
      resourcesPath: resources,
      isPackaged: true,
      env: { XGURU_DATA_DIR: join(root, "data") },
    });
    expect(pkgPaths.webDistDir).toBe(join(resources, "web-dist"));
    expect(pkgPaths.migrationsFolder).toBe(join(resources, "migrations"));
  });
});
