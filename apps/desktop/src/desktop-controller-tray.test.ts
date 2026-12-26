import { startServer } from "@x-guru/server/server";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type DesktopPlatformAdapter,
  type ManagedWindow,
  createDesktopController,
} from "./desktop-controller.js";
import type { TrayMenuAction } from "./hud-format.js";
import { DESKTOP_QUICK_CAPTURE_ACCELERATOR } from "./index.js";
import type { DesktopNotificationPayload, DesktopWorkspaceRoute } from "./types.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

function createWindowStub(): ManagedWindow & { urls: string[]; visible: boolean } {
  const win = {
    urls: [] as string[],
    visible: false,
    destroyed: false,
    loadURL: (url: string) => {
      win.urls.push(url);
      return Promise.resolve();
    },
    show: () => {
      win.visible = true;
    },
    hide: () => {
      win.visible = false;
    },
    focus: () => {},
    close: () => {
      win.visible = false;
      win.destroyed = true;
    },
    isVisible: () => win.visible && !win.destroyed,
    isDestroyed: () => win.destroyed,
  };
  return win;
}

function createTrayState() {
  return {
    clock: Date.parse("2026-12-27T10:00:00.000Z"),
    lastTrayTitle: "",
    setContextMenuCalls: 0,
    lastTrayMenu: [] as readonly TrayMenuAction[],
    trayActionHandler: null as ((item: TrayMenuAction) => void) | null,
    quitCalled: false,
  };
}

const FAKE_SAFE_STORAGE: DesktopPlatformAdapter["safeStorage"] = {
  isAsyncEncryptionAvailable: () => Promise.resolve(true),
  encryptStringAsync: (p) => Promise.resolve(Buffer.from(p, "utf8")),
  decryptStringAsync: (b) =>
    Promise.resolve({ shouldReEncrypt: false, result: b.toString("utf8") }),
};

interface TrayTestRefs {
  mainWindow: ReturnType<typeof createWindowStub>;
  quickCaptureWindow: ReturnType<typeof createWindowStub>;
  notifications: {
    payload: DesktopNotificationPayload;
    onClick: (r: DesktopWorkspaceRoute) => void;
  }[];
  state: ReturnType<typeof createTrayState>;
}

function buildTrayAdapter(
  dataDir: string,
  webDistDir: string,
  refs: TrayTestRefs,
): DesktopPlatformAdapter {
  return {
    platform: "darwin",
    quickCaptureAccelerator: DESKTOP_QUICK_CAPTURE_ACCELERATOR,
    dataDir,
    webDistDir,
    migrationsFolder: undefined,
    preloadPath: "/tmp/preload.cjs",
    now: () => refs.state.clock,
    sprintBlockDurationMs: 10_000,
    tickIntervalMs: 0,
    startLocalServer: (opts) =>
      startServer({ hostname: "127.0.0.1", port: 0, contextOptions: opts }),
    createMainWindow: ({ initialUrl }) => {
      void refs.mainWindow.loadURL(initialUrl);
      return refs.mainWindow;
    },
    createQuickCaptureWindow: () => refs.quickCaptureWindow,
    createTray: () => ({
      setTitle: (title) => {
        refs.state.lastTrayTitle = title;
      },
      setToolTip: () => {},
      setContextMenu: (items, onAction) => {
        refs.state.lastTrayMenu = items;
        refs.state.trayActionHandler = onAction;
        refs.state.setContextMenuCalls += 1;
      },
      destroy: () => {},
    }),
    showNotification: (payload, onClick) => {
      refs.notifications.push({ payload, onClick });
    },
    registerGlobalShortcut: () => true,
    unregisterAllShortcuts: () => {},
    registerIpcHandler: () => {},
    removeIpcHandler: () => {},
    openExternal: () => Promise.resolve(),
    quitApp: () => {
      refs.state.quitCalled = true;
    },
    safeStorage: FAKE_SAFE_STORAGE,
  };
}

function createTrayHarness() {
  const dataDir = mkdtempSync(join(tmpdir(), "xguru-tray-data-"));
  const webDistDir = mkdtempSync(join(tmpdir(), "xguru-tray-web-"));
  tempDirs.push(dataDir, webDistDir);
  mkdirSync(join(webDistDir, "assets"), { recursive: true });
  writeFileSync(join(webDistDir, "index.html"), "<!doctype html><div>X-Guru</div>", "utf8");

  const mainWindow = createWindowStub();
  const quickCaptureWindow = createWindowStub();
  const notifications: {
    payload: DesktopNotificationPayload;
    onClick: (r: DesktopWorkspaceRoute) => void;
  }[] = [];
  const state = createTrayState();
  const adapter = buildTrayAdapter(dataDir, webDistDir, {
    mainWindow,
    quickCaptureWindow,
    notifications,
    state,
  });

  const triggerTrayItem = (id: string) => {
    const found = state.lastTrayMenu.find((item) => item.id === id);
    if (found === undefined) {
      throw new Error(`Tray item not found: ${id}`);
    }
    state.trayActionHandler?.(found);
  };

  return { adapter, mainWindow, quickCaptureWindow, notifications, state, triggerTrayItem };
}

async function completeBlocksAndCheckAnchor(
  controller: ReturnType<typeof createDesktopController>,
  h: ReturnType<typeof createTrayHarness>,
  serverUrl: string,
) {
  await fetch(`${serverUrl}/api/today/sprint`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ offlineAnchorCompleted: true }),
  });
  controller.startSprintBlock(2);
  h.state.clock += 10_000;
  controller.tick();
  controller.startSprintBlock(3);
  h.state.clock += 10_000;
  controller.tick();
  expect(h.notifications.some((n) => n.payload.category === "offline_anchor")).toBe(true);
  await vi.waitFor(async () => {
    const res = await fetch(`${serverUrl}/api/today`);
    expect(await res.json()).toMatchObject({
      sprint: { block3Completed: true, offlineAnchorCompleted: true },
    });
  });
}

describe("DesktopController tray diffing, sprint timer & anchor persistence", () => {
  it("diffs tray menu on idle ticks, runs sprint blocks, routes clicks, and preserves anchor", async () => {
    const h = createTrayHarness();
    const controller = createDesktopController(h.adapter);
    const started = await controller.start();
    try {
      const menuCallsAfterStart = h.state.setContextMenuCalls;
      controller.tick();
      controller.tick();
      expect(h.state.setContextMenuCalls).toBe(menuCallsAfterStart);

      h.triggerTrayItem("sprint-start-1");
      expect(h.state.setContextMenuCalls).toBeGreaterThan(menuCallsAfterStart);
      expect(h.state.lastTrayTitle).toContain("B1 10s");
      h.state.clock += 10_000;
      controller.tick();
      expect(h.notifications.some((n) => n.payload.category === "sprint_transition")).toBe(true);
      h.notifications[0]?.onClick("/studio");
      expect(h.mainWindow.urls.at(-1)).toBe(`${started.serverUrl}/studio`);

      controller.startSprintBlock(2);
      h.triggerTrayItem("sprint-stop");
      h.triggerTrayItem("quick-capture");
      controller.closeQuickCapture();
      h.triggerTrayItem("nav-radar");
      await completeBlocksAndCheckAnchor(controller, h, started.serverUrl);
      h.triggerTrayItem("quit");
      expect(h.state.quitCalled).toBe(true);
    } finally {
      await controller.stop();
    }
  });
});
