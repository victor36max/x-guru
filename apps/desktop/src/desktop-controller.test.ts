import { startServer } from "@x-guru/server/server";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DESKTOP_NAVIGATE_CHANNEL,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT,
  DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT,
  DESKTOP_SAFE_SECRETS_STATUS_CHANNEL,
  type DesktopPlatformAdapter,
  type ManagedTray,
  type ManagedWindow,
  createDesktopController,
} from "./desktop-controller.js";
import type { TrayMenuAction } from "./hud-format.js";
import { DESKTOP_QUICK_CAPTURE_ACCELERATOR } from "./index.js";
import type { DesktopNotificationPayload, DesktopWorkspaceRoute } from "./types.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

function createFakeWindow() {
  const win: ManagedWindow & {
    urls: string[];
    visible: boolean;
    destroyed: boolean;
    focusCalls: number;
    preloadResult: boolean;
  } = {
    urls: [],
    visible: false,
    destroyed: false,
    focusCalls: 0,
    preloadResult: true,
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
    focus: () => {
      win.focusCalls += 1;
    },
    close: () => {
      win.visible = false;
      win.destroyed = true;
    },
    isVisible: () => win.visible && !win.destroyed,
    isDestroyed: () => win.destroyed,
    waitForLoad: () => Promise.resolve(),
    executeJavaScript: () => Promise.resolve(win.preloadResult),
  };
  return win;
}

interface HarnessRefs {
  readonly mainWindow: ReturnType<typeof createFakeWindow>;
  readonly quickCaptureWindow: ReturnType<typeof createFakeWindow>;
  readonly ipcHandlers: Map<string, (arg: unknown) => unknown>;
  readonly notifications: {
    payload: DesktopNotificationPayload;
    onClick: (r: DesktopWorkspaceRoute) => void;
  }[];
  readonly openedExternalUrls: string[];
  readonly state: ReturnType<typeof INITIAL_HARNESS_STATE>;
}

function buildTray(refs: HarnessRefs): ManagedTray {
  return {
    setTitle: (title) => {
      refs.state.lastTrayTitle = title;
      refs.state.setTitleCalls += 1;
    },
    setToolTip: () => {},
    setContextMenu: (items, onAction) => {
      refs.state.lastTrayMenu = items;
      refs.state.trayActionHandler = onAction;
      refs.state.setContextMenuCalls += 1;
    },
    destroy: () => {},
  };
}

const FAKE_SAFE_STORAGE: DesktopPlatformAdapter["safeStorage"] = {
  isAsyncEncryptionAvailable: () => Promise.resolve(true),
  encryptStringAsync: (p) => Promise.resolve(Buffer.from(p, "utf8")),
  decryptStringAsync: (b) =>
    Promise.resolve({ shouldReEncrypt: false, result: b.toString("utf8") }),
};

const startLocalTestServer: DesktopPlatformAdapter["startLocalServer"] = ({
  dataDir,
  webDistDir,
  migrationsFolder,
}) =>
  startServer({
    hostname: "127.0.0.1",
    port: 0,
    contextOptions: { dataDir, webDistDir, migrationsFolder },
  });

function buildAdapter(
  dataDir: string,
  webDistDir: string,
  refs: HarnessRefs,
): DesktopPlatformAdapter {
  const tray = buildTray(refs);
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
    startLocalServer: startLocalTestServer,
    createMainWindow: ({ initialUrl, onExternalUrl, onClosed }) => {
      refs.state.externalHandler = onExternalUrl;
      refs.state.mainClosedHandler = onClosed;
      refs.mainWindow.destroyed = false;
      void refs.mainWindow.loadURL(initialUrl);
      return refs.mainWindow;
    },
    createQuickCaptureWindow: () => refs.quickCaptureWindow,
    createTray: () => tray,
    showNotification: (payload, onClick) => {
      refs.notifications.push({ payload, onClick });
    },
    registerGlobalShortcut: (_acc, h) => {
      refs.state.shortcutHandler = h;
      return true;
    },
    unregisterAllShortcuts: vi.fn<() => void>(),
    registerIpcHandler: (ch, h) => {
      refs.ipcHandlers.set(ch, h);
    },
    removeIpcHandler: (ch) => {
      refs.ipcHandlers.delete(ch);
    },
    openExternal: (url) => {
      refs.openedExternalUrls.push(url);
      return Promise.resolve();
    },
    quitApp: () => {
      refs.state.quitCalled = true;
    },
    safeStorage: FAKE_SAFE_STORAGE,
  };
}

const INITIAL_HARNESS_STATE = () => ({
  clock: Date.parse("2026-12-27T10:00:00.000Z"),
  lastTrayTitle: "",
  setTitleCalls: 0,
  setContextMenuCalls: 0,
  lastTrayMenu: [] as readonly TrayMenuAction[],
  trayActionHandler: null as ((item: TrayMenuAction) => void) | null,
  shortcutHandler: null as (() => void) | null,
  externalHandler: null as ((url: string) => void) | null,
  mainClosedHandler: null as (() => void) | null,
  quitCalled: false,
});

function createHarness() {
  const dataDir = createTempDir("xguru-ctrl-data-");
  const webDistDir = createTempDir("xguru-ctrl-web-");
  mkdirSync(join(webDistDir, "assets"), { recursive: true });
  writeFileSync(join(webDistDir, "index.html"), "<!doctype html><div>X-Guru Web</div>", "utf8");
  const refs: HarnessRefs = {
    mainWindow: createFakeWindow(),
    quickCaptureWindow: createFakeWindow(),
    ipcHandlers: new Map(),
    notifications: [],
    openedExternalUrls: [],
    state: INITIAL_HARNESS_STATE(),
  };
  const triggerTrayItem = (id: string) => {
    const found = refs.state.lastTrayMenu.find((item) => item.id === id);
    if (found === undefined) {
      throw new Error(`Tray item not found: ${id}`);
    }
    refs.state.trayActionHandler?.(found);
  };
  return { adapter: buildAdapter(dataDir, webDistDir, refs), ...refs, triggerTrayItem };
}

function assertFocusPreservesUrl(
  controller: ReturnType<typeof createDesktopController>,
  h: ReturnType<typeof createHarness>,
  serverUrl: string,
) {
  const urlCount = h.mainWindow.urls.length;
  const focusBefore = h.mainWindow.focusCalls;
  controller.focusMainWindow();
  expect(h.mainWindow.urls).toHaveLength(urlCount);
  expect(h.mainWindow.focusCalls).toBe(focusBefore + 1);
  h.mainWindow.close();
  h.state.mainClosedHandler?.();
  controller.focusMainWindow();
  expect(h.mainWindow.urls.at(-1)).toBe(`${serverUrl}/`);
}

describe("DesktopController workspaces & external links", () => {
  it("boots local server + SPA, serves all 5 workspaces, guards links, and focuses without reload", async () => {
    const h = createHarness();
    const controller = createDesktopController(h.adapter);
    const started = await controller.start();
    try {
      expect(started.port).toBeGreaterThan(0);
      expect(controller.getHudTitle()).toBe("0/80");
      expect(controller.getLiveState()?.snapshot.xApiEnabled).toBe(false);
      const routes: readonly DesktopWorkspaceRoute[] = ["/", "/studio", "/radar", "/vault", "/lab"];
      const statuses = await Promise.all(
        routes.map(async (route) => (await fetch(`${started.serverUrl}${route}`)).status),
      );
      expect(statuses).toStrictEqual([200, 200, 200, 200, 200]);
      h.state.externalHandler?.("https://x.com/intent/tweet?text=hi");
      h.state.externalHandler?.("file:///etc/passwd");
      expect(h.openedExternalUrls).toStrictEqual(["https://x.com/intent/tweet?text=hi"]);
      h.state.shortcutHandler?.();
      expect(h.quickCaptureWindow.isVisible()).toBe(true);
      expect(await controller.verifyQuickCapturePreload()).toBe(true);
      h.state.shortcutHandler?.();
      expect(h.quickCaptureWindow.isVisible()).toBe(false);
      await controller.navigate("/studio");
      assertFocusPreservesUrl(controller, h, started.serverUrl);
    } finally {
      await controller.stop();
      await controller.stop();
      expect(h.ipcHandlers.size).toBe(0);
    }
  });
});

describe("DesktopController Quick Capture IPC", () => {
  it("saves Tomorrow's 3 Lines and Story Bank via IPC while rejecting Drafts", async () => {
    const h = createHarness();
    const controller = createDesktopController(h.adapter);
    await controller.start();
    try {
      const submit = h.ipcHandlers.get(DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT);
      expect(await submit?.({ target: "draft", body: "never" })).toMatchObject({ ok: false });
      expect(await submit?.({ target: "tomorrow_line", line: "Ship capture" })).toMatchObject({
        ok: true,
        tomorrowLinesCount: 1,
      });
      expect(
        await submit?.({
          target: "story_bank",
          title: "Menu bar HUD",
          rawNote: "Zero refreshes.",
          sharpDetail: "9 replies",
          onlyIKnowFact: "Zero X API calls",
        }),
      ).toMatchObject({ ok: true, target: "story_bank" });
      expect(await h.ipcHandlers.get(DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT)?.(null)).toMatchObject({
        tomorrowLinesCount: 1,
      });
      expect(await h.ipcHandlers.get(DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE)?.(null)).toStrictEqual({
        ok: true,
      });
      expect(await h.ipcHandlers.get(DESKTOP_NAVIGATE_CHANNEL)?.("/vault")).toStrictEqual({
        ok: true,
        route: "/vault",
      });
      expect(await h.ipcHandlers.get(DESKTOP_NAVIGATE_CHANNEL)?.("/bad")).toStrictEqual({
        ok: false,
      });
      expect(await h.ipcHandlers.get(DESKTOP_SAFE_SECRETS_STATUS_CHANNEL)?.(null)).toMatchObject({
        available: true,
      });
    } finally {
      await controller.stop();
    }
  });
});
