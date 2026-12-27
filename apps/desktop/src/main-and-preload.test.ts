import { describe, expect, it, vi } from "vitest";

interface WindowState {
  options: Record<string, unknown>;
  loadedUrls: string[];
  windowOpenHandler?: (details: { url: string }) => { action: string };
  willNavigateHandler?: (event: { preventDefault: () => void }, url: string) => void;
  events: Map<string, () => void>;
  visible: boolean;
  destroyed: boolean;
}

interface NotifState {
  title: string;
  body: string;
  shown: boolean;
  clickHandler?: () => void;
}

const hoisted = vi.hoisted(() => {
  const windowStates: WindowState[] = [];
  const notifStates: NotifState[] = [];
  const ipcHandlers = new Map<string, (event: unknown, arg: unknown) => unknown>();
  const externalUrls: string[] = [];
  const flags = { quitCalled: false };

  return { windowStates, notifStates, ipcHandlers, externalUrls, flags };
});

function MockTray(this: Record<string, unknown>) {
  let destroyed = false;
  this["setTitle"] = () => {};
  this["setToolTip"] = () => {};
  this["setContextMenu"] = () => {};
  this["isDestroyed"] = () => destroyed;
  this["destroy"] = () => {
    destroyed = true;
  };
}

function MockBrowserWindow(this: Record<string, unknown>, options: Record<string, unknown>) {
  const st: WindowState = {
    options,
    loadedUrls: [],
    events: new Map(),
    visible: false,
    destroyed: false,
  };
  hoisted.windowStates.push(st);
  this["webContents"] = {
    setWindowOpenHandler: (fn: (d: { url: string }) => { action: string }) => {
      st.windowOpenHandler = fn;
    },
    on: (ev: string, fn: (e: { preventDefault: () => void }, url: string) => void) => {
      if (ev === "will-navigate") {
        st.willNavigateHandler = fn;
      }
    },
    once: (_ev: string, fn: () => void) => {
      fn();
    },
    isLoading: () => false,
    getURL: () => st.loadedUrls.at(-1) ?? "",
    executeJavaScript: () => Promise.resolve(true),
    send: vi.fn<(channel: string, payload?: unknown) => void>(),
  };
  this["loadURL"] = (u: string) => {
    st.loadedUrls.push(u);
    return Promise.resolve();
  };
  this["show"] = () => {
    st.visible = true;
  };
  this["hide"] = () => {
    st.visible = false;
  };
  this["focus"] = () => {};
  this["close"] = () => {
    st.destroyed = true;
  };
  this["isVisible"] = () => st.visible;
  this["isDestroyed"] = () => st.destroyed;
  this["on"] = (ev: string, h: () => void) => {
    st.events.set(ev, h);
  };
}

function MockNotification(this: Record<string, unknown>, opts: { title: string; body: string }) {
  const st: NotifState = { title: opts.title, body: opts.body, shown: false };
  hoisted.notifStates.push(st);
  this["on"] = (ev: string, h: () => void) => {
    if (ev === "click") {
      st.clickHandler = h;
    }
  };
  this["show"] = () => {
    st.shown = true;
  };
}
MockNotification.isSupported = () => true;

vi.mock("electron", () => ({
  app: {
    isPackaged: false,
    whenReady: () => Promise.resolve(),
    on: () => {},
    quit: () => {
      hoisted.flags.quitCalled = true;
    },
    exit: () => {},
  },
  BrowserWindow: MockBrowserWindow,
  Tray: MockTray,
  Notification: MockNotification,
  Menu: { buildFromTemplate: (t: unknown) => t },
  nativeImage: { createFromDataURL: () => ({ setTemplateImage: vi.fn<() => void>() }) },
  screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 24, width: 1440, height: 876 } }) },
  globalShortcut: { register: () => true, unregisterAll: () => {} },
  ipcMain: {
    handle: (ch: string, fn: (ev: unknown, arg: unknown) => unknown) => {
      hoisted.ipcHandlers.set(ch, fn);
    },
    removeHandler: (ch: string) => {
      hoisted.ipcHandlers.delete(ch);
    },
  },
  shell: {
    openExternal: (u: string) => {
      hoisted.externalUrls.push(u);
      return Promise.resolve();
    },
  },
  safeStorage: {
    isAsyncEncryptionAvailable: () => Promise.resolve(true),
    encryptStringAsync: (p: string) => Promise.resolve(Buffer.from(`sealed:${p}`)),
    decryptStringAsync: (b: Buffer) =>
      Promise.resolve({
        shouldReEncrypt: false,
        result: b.toString("utf8").replace(/^sealed:/u, ""),
      }),
  },
  contextBridge: undefined,
  ipcRenderer: undefined,
}));

import { createElectronPlatformAdapter, isElectronRuntime } from "./main.js";

describe("Electron runtime detection", () => {
  it("detects Electron runtime only outside Vitest", () => {
    expect(isElectronRuntime({ ...process.versions, electron: "45.8.2" }, {})).toBe(true);
    expect(isElectronRuntime({ ...process.versions, electron: "45.8.2" }, { VITEST: "true" })).toBe(
      false,
    );
    expect(isElectronRuntime(process.versions, {})).toBe(false);
  });
});

describe("BrowserWindow security & Quick Capture guards", () => {
  it("configures BrowserWindow sandbox, external link guard, and Quick Capture window", () => {
    const adapter = createElectronPlatformAdapter();
    const externalClicks: string[] = [];
    const mainWin = adapter.createMainWindow({
      preloadPath: "/tmp/preload.cjs",
      initialUrl: "http://127.0.0.1:4123/",
      onExternalUrl: (u) => {
        externalClicks.push(u);
      },
      onClosed: () => {},
    });
    const createdMain = hoisted.windowStates.at(-1);
    expect(createdMain?.options["webPreferences"]).toMatchObject({
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    });
    expect(createdMain?.windowOpenHandler?.({ url: "https://x.com/home" })).toStrictEqual({
      action: "deny",
    });
    const preventDefault = vi.fn<() => void>();
    createdMain?.willNavigateHandler?.({ preventDefault }, "https://x.com/intent/tweet");
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(externalClicks).toHaveLength(2);
    mainWin.show();
    expect(mainWin.isVisible()).toBe(true);
    mainWin.send?.("xguru:open-ask-agent");
    mainWin.send?.("xguru:open-ask-agent", { source: "tray" });
    mainWin.hide();
    mainWin.focus();
    mainWin.close();
    mainWin.send?.("xguru:open-ask-agent");
    const qcWin = adapter.createQuickCaptureWindow({
      preloadPath: "/tmp/preload.cjs",
      htmlContent: "<html>QC</html>",
      onClosed: () => {},
    });
    const createdQc = hoisted.windowStates.at(-1);
    expect(createdQc?.windowOpenHandler?.({ url: "https://evil.example" })).toStrictEqual({
      action: "deny",
    });
    const qcPrevent = vi.fn<() => void>();
    createdQc?.willNavigateHandler?.({ preventDefault: qcPrevent }, "https://evil.example");
    expect(qcPrevent).toHaveBeenCalledOnce();
    createdQc?.events.get("blur")?.();
    qcWin.close();
  });
});

describe("Electron Tray, Notifications & async safeStorage", () => {
  it("wires Tray HUD, Notification click routing, IPC, shortcuts, and async safeStorage", async () => {
    const adapter = createElectronPlatformAdapter();
    const tray = adapter.createTray();
    tray?.setTitle("14/80");
    tray?.setToolTip("X-Guru HUD");
    tray?.setContextMenu(
      [
        { type: "label", label: "Replies: 14/80", enabled: false },
        { type: "separator" },
        { type: "action", id: "nav-studio", label: "Open Studio", route: "/studio" },
      ],
      () => {},
    );
    tray?.destroy();

    const clickedRoutes: string[] = [];
    adapter.showNotification(
      {
        id: "n-1",
        category: "offline_anchor",
        title: "60 minutes done",
        body: "Anchor.",
        route: "/",
      },
      (route) => {
        clickedRoutes.push(route);
      },
    );
    hoisted.notifStates.at(-1)?.clickHandler?.();
    expect(clickedRoutes).toStrictEqual(["/"]);

    expect(adapter.registerGlobalShortcut("CommandOrControl+Shift+X", () => {})).toBe(true);
    adapter.unregisterAllShortcuts();
    adapter.registerIpcHandler("test:chan", (arg) => arg);
    expect(hoisted.ipcHandlers.get("test:chan")?.({}, "ok")).toBe("ok");
    adapter.removeIpcHandler("test:chan");
    await adapter.openExternal("https://x.com");
    adapter.quitApp();
    expect(hoisted.flags.quitCalled).toBe(true);

    expect(await adapter.safeStorage.isAsyncEncryptionAvailable()).toBe(true);
    const enc = await adapter.safeStorage.encryptStringAsync("secret");
    expect(await adapter.safeStorage.decryptStringAsync(enc)).toStrictEqual({
      shouldReEncrypt: false,
      result: "secret",
    });
  });
});
