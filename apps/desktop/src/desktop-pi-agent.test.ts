import { startServer } from "@x-guru/server/server";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DESKTOP_AUTH_ENC_FILENAME,
  DESKTOP_OPEN_ASK_AGENT_CHANNEL,
  DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL,
  DESKTOP_QUICK_CAPTURE_ACCELERATOR,
  type DesktopPlatformAdapter,
  type ManagedWindow,
  type TrayMenuAction,
  buildTrayMenuModel,
  createDesktopController,
  isAllowedExternalAuthUrl,
} from "./index.js";
import { isPlainRecord } from "./types.js";

vi.mock("electron", () => ({
  contextBridge: undefined,
  ipcRenderer: undefined,
}));

import { createDesktopPreloadBridge } from "./preload.js";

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

function createStubWindow(sentEvents: string[]): ManagedWindow {
  let visible = false;
  let destroyed = false;
  return {
    loadURL: () => Promise.resolve(),
    show: () => {
      visible = true;
    },
    hide: () => {
      visible = false;
    },
    focus: () => {},
    close: () => {
      destroyed = true;
    },
    isVisible: () => visible && !destroyed,
    isDestroyed: () => destroyed,
    waitForLoad: () => Promise.resolve(),
    send: (channel) => {
      sentEvents.push(channel);
    },
  };
}

const TEST_KEYCHAIN_STORAGE: DesktopPlatformAdapter["safeStorage"] = {
  isAsyncEncryptionAvailable: () => Promise.resolve(true),
  encryptStringAsync: (p) => Promise.resolve(Buffer.from(`keychain:${p}`, "utf8")),
  decryptStringAsync: (b) =>
    Promise.resolve({
      shouldReEncrypt: false,
      result: b.toString("utf8").replace(/^keychain:/u, ""),
    }),
};

const startTestEmbeddedServer: DesktopPlatformAdapter["startLocalServer"] = ({
  skillsDir,
  credentialStore,
  ...rest
}) =>
  startServer({
    hostname: "127.0.0.1",
    port: 0,
    contextOptions: { ...rest, skillsDir, credentialStore },
  });

function createTrayStub(trayState: {
  menu: readonly TrayMenuAction[];
  handler: ((item: TrayMenuAction) => void) | null;
}) {
  return {
    setTitle: () => {},
    setToolTip: () => {},
    setContextMenu: (
      items: readonly TrayMenuAction[],
      onAction: (item: TrayMenuAction) => void,
    ) => {
      trayState.menu = items;
      trayState.handler = onAction;
    },
    destroy: () => {},
  };
}

function createPiDesktopHarness() {
  const dataDir = createTempDir("xguru-pi-ctrl-data-");
  const webDistDir = createTempDir("xguru-pi-ctrl-web-");
  writeFileSync(join(webDistDir, "index.html"), "<!doctype html><div>X-Guru</div>", "utf8");

  const sentEvents: string[] = [];
  const openedUrls: string[] = [];
  const ipcHandlers = new Map<string, (arg: unknown) => unknown>();
  const trayState: {
    menu: readonly TrayMenuAction[];
    handler: ((item: TrayMenuAction) => void) | null;
  } = { menu: [], handler: null };
  const mainWin = createStubWindow(sentEvents);

  const adapter: DesktopPlatformAdapter = {
    platform: "darwin",
    quickCaptureAccelerator: DESKTOP_QUICK_CAPTURE_ACCELERATOR,
    dataDir,
    webDistDir,
    migrationsFolder: undefined,
    skillsDir: resolve(import.meta.dirname, "../../../skills"),
    preloadPath: "/tmp/preload.cjs",
    tickIntervalMs: 0,
    startLocalServer: startTestEmbeddedServer,
    createMainWindow: () => mainWin,
    createQuickCaptureWindow: () => mainWin,
    createTray: () => createTrayStub(trayState),
    showNotification: () => {},
    registerGlobalShortcut: () => true,
    unregisterAllShortcuts: () => {},
    registerIpcHandler: (ch, h) => {
      ipcHandlers.set(ch, h);
    },
    removeIpcHandler: (ch) => {
      ipcHandlers.delete(ch);
    },
    openExternal: (url) => {
      openedUrls.push(url);
      return Promise.resolve();
    },
    quitApp: () => {},
    safeStorage: TEST_KEYCHAIN_STORAGE,
  };

  return { adapter, dataDir, sentEvents, openedUrls, ipcHandlers, trayState };
}

function readIdsFromResponse(raw: unknown, field: string): string[] {
  if (!isPlainRecord(raw)) {
    return [];
  }
  const value = raw[field];
  if (!Array.isArray(value)) {
    return [];
  }
  const ids: string[] = [];
  for (const item of value) {
    if (isPlainRecord(item) && typeof item["id"] === "string") {
      ids.push(item["id"]);
    }
  }
  return ids;
}

describe("External OAuth URL allowlist", () => {
  it("allows only https: and loopback http://localhost or http://127.0.0.1 URLs", () => {
    expect(isAllowedExternalAuthUrl("https://claude.ai/oauth/authorize?client_id=abc")).toBe(true);
    expect(isAllowedExternalAuthUrl("http://localhost:1455/auth/callback")).toBe(true);
    expect(isAllowedExternalAuthUrl("http://127.0.0.1:3001/api/auth/oauth/callback")).toBe(true);
    expect(isAllowedExternalAuthUrl("http://example.com/oauth")).toBe(false);
    expect(isAllowedExternalAuthUrl("http://127.0.0.2/oauth")).toBe(false);
    expect(isAllowedExternalAuthUrl("file:///etc/passwd")).toBe(false);
    expect(isAllowedExternalAuthUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedExternalAuthUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isAllowedExternalAuthUrl("x-guru://evil")).toBe(false);
    expect(isAllowedExternalAuthUrl("https://user:pass@claude.ai/oauth")).toBe(false);
    expect(isAllowedExternalAuthUrl("")).toBe(false);
    expect(isAllowedExternalAuthUrl(null)).toBe(false);
  });
});

describe("Preload OAuth & Ask Agent IPC bridge", () => {
  it("validates external auth URLs in preload and buffers/delivers Ask Agent IPC events", async () => {
    const invoked: { channel: string; arg: unknown }[] = [];
    const subscribers = new Map<string, () => void>();
    const bridge = createDesktopPreloadBridge(
      (channel, arg) => {
        invoked.push({ channel, arg });
        return Promise.resolve({ ok: true });
      },
      "darwin",
      (channel, listener) => {
        subscribers.set(channel, listener);
        return () => {
          subscribers.delete(channel);
        };
      },
    );

    await bridge.openExternalAuthUrl("https://x.ai/activate");
    expect(invoked).toStrictEqual([
      { channel: DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL, arg: "https://x.ai/activate" },
    ]);
    await expect(bridge.openExternalAuthUrl("javascript:alert(1)")).rejects.toThrow(
      "Blocked external auth URL",
    );

    const rejecting = createDesktopPreloadBridge(() =>
      Promise.resolve({ ok: false, error: "Rejected by main" }),
    );
    await expect(rejecting.openExternalAuthUrl("https://claude.ai/oauth")).rejects.toThrow(
      "Rejected by main",
    );

    subscribers.get(DESKTOP_OPEN_ASK_AGENT_CHANNEL)?.();
    const onOpen = vi.fn<() => void>();
    const unsubscribe = bridge.onOpenAskAgent(onOpen);
    expect(onOpen).toHaveBeenCalledTimes(1);
    subscribers.get(DESKTOP_OPEN_ASK_AGENT_CHANNEL)?.();
    expect(onOpen).toHaveBeenCalledTimes(2);
    unsubscribe();
    subscribers.get(DESKTOP_OPEN_ASK_AGENT_CHANNEL)?.();
    expect(onOpen).toHaveBeenCalledTimes(2);
  });
});

function triggerAskAgentMenuItem(trayState: {
  menu: readonly TrayMenuAction[];
  handler: ((item: TrayMenuAction) => void) | null;
}) {
  const item = trayState.menu.find((entry) => entry.id === "ask-agent");
  if (item === undefined) {
    throw new Error("Expected ask-agent tray menu item");
  }
  trayState.handler?.(item);
}

describe("DesktopController Ask Agent menu IPC & embedded Pi integration", () => {
  it("wires Ask Agent (⌘J) tray item, OAuth URL IPC, Keychain store, and skills", async () => {
    const h = createPiDesktopHarness();
    const menuTemplate = buildTrayMenuModel(
      null,
      { active: false, blockNumber: 1, endsAtMs: null, remainingMs: 0, completedBlocks: [] },
      Date.now(),
    );
    expect(menuTemplate).toContainEqual(
      expect.objectContaining({ id: "ask-agent", label: "Ask Agent (⌘J)" }),
    );

    const controller = createDesktopController(h.adapter);
    const started = await controller.start();
    try {
      triggerAskAgentMenuItem(h.trayState);
      await vi.waitFor(() => {
        expect(h.sentEvents).toContain(DESKTOP_OPEN_ASK_AGENT_CHANNEL);
      });

      const openAuth = h.ipcHandlers.get(DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL);
      expect(await openAuth?.("https://x.ai/activate")).toStrictEqual({ ok: true });
      expect(await openAuth?.("http://127.0.0.1:1455/cb")).toStrictEqual({ ok: true });
      expect(await openAuth?.("javascript:alert(1)")).toMatchObject({ ok: false });
      expect(h.openedUrls).toStrictEqual(["https://x.ai/activate", "http://127.0.0.1:1455/cb"]);

      const skillsRes = await fetch(`${started.serverUrl}/api/agent/skills`);
      expect(readIdsFromResponse(await skillsRes.json(), "skills").length).toBeGreaterThanOrEqual(
        10,
      );

      const saveKeyRes = await fetch(`${started.serverUrl}/api/ai/providers/groq/api-key`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: "gsk_desktop_keychain_secret" }),
      });
      expect(saveKeyRes.status).toBe(200);
      const encOnDisk = readFileSync(join(h.dataDir, DESKTOP_AUTH_ENC_FILENAME), "utf8");
      expect(encOnDisk).not.toContain("gsk_desktop_keychain_secret");
      expect(encOnDisk).toContain('"groq"');

      const providersRes = await fetch(`${started.serverUrl}/api/ai/providers`);
      expect(readIdsFromResponse(await providersRes.json(), "providers")).toContain("groq");
    } finally {
      await controller.stop();
    }
  });
});
