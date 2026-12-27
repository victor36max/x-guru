import { BrowserWindow, type MenuItemConstructorOptions, screen } from "electron";
import {
  type DesktopPlatformAdapter,
  type ManagedWindow,
  isLocalAppOrigin,
} from "./desktop-controller-types.js";
import type { TrayMenuAction } from "./hud-format.js";

export function toElectronMenuTemplate(
  items: readonly TrayMenuAction[],
  onAction: (item: TrayMenuAction) => void,
): MenuItemConstructorOptions[] {
  return items.map((item): MenuItemConstructorOptions => {
    if (item.type === "separator") {
      return { type: "separator" };
    }
    if (item.type === "label") {
      return { label: item.label ?? "", enabled: false };
    }
    return {
      label: item.label ?? "",
      enabled: item.enabled ?? true,
      accelerator: item.accelerator,
      click: () => {
        onAction(item);
      },
    };
  });
}

function isAbortedNavigationError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const code = "code" in error ? error.code : undefined;
  const errno = "errno" in error ? error.errno : undefined;
  return code === "ERR_ABORTED" || errno === -3;
}

function waitForBrowserWindowLoad(win: BrowserWindow): Promise<void> {
  if (win.isDestroyed()) {
    return Promise.resolve();
  }
  if (!win.webContents.isLoading() && win.webContents.getURL().length > 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      resolve();
    }, 5000);
    win.webContents.once("did-finish-load", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

export function wrapBrowserWindow(win: BrowserWindow): ManagedWindow {
  return {
    loadURL: async (url) => {
      try {
        await win.loadURL(url);
      } catch (error) {
        if (!isAbortedNavigationError(error)) {
          throw error;
        }
      }
    },
    show: () => {
      win.show();
    },
    hide: () => {
      win.hide();
    },
    focus: () => {
      win.focus();
    },
    close: () => {
      if (!win.isDestroyed()) {
        win.close();
      }
    },
    isVisible: () => !win.isDestroyed() && win.isVisible(),
    isDestroyed: () => win.isDestroyed(),
    waitForLoad: () => waitForBrowserWindowLoad(win),
    executeJavaScript: (code) => win.webContents.executeJavaScript(code, true),
    send: (channel, payload) => {
      if (win.isDestroyed()) {
        return;
      }
      if (payload === undefined) {
        win.webContents.send(channel);
      } else {
        win.webContents.send(channel, payload);
      }
    },
  };
}

export function createElectronMainWindow(
  smokeMode: boolean,
  options: Parameters<DesktopPlatformAdapter["createMainWindow"]>[0],
): ManagedWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    show: !smokeMode,
    title: "X-Guru",
    backgroundColor: "#0b1230",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!isLocalAppOrigin(url, options.initialUrl)) {
      options.onExternalUrl(url);
    }
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (!isLocalAppOrigin(url, options.initialUrl)) {
      event.preventDefault();
      options.onExternalUrl(url);
    }
  });

  win.on("closed", options.onClosed);
  void win.loadURL(options.initialUrl).catch(() => {
    // Ignore ERR_ABORTED when immediately superseded by another navigation.
  });
  return wrapBrowserWindow(win);
}

export function createElectronQuickCaptureWindow(
  smokeMode: boolean,
  options: Parameters<DesktopPlatformAdapter["createQuickCaptureWindow"]>[0],
): ManagedWindow {
  const display = screen.getPrimaryDisplay();
  const width = 580;
  const height = 310;
  const x = Math.round(display.workArea.x + (display.workArea.width - width) / 2);
  const y = Math.round(display.workArea.y + Math.min(120, display.workArea.height * 0.14));

  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    show: false,
    frame: false,
    resizable: false,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: "#0b1230",
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(options.htmlContent)}`;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== dataUrl) {
      event.preventDefault();
    }
  });

  win.on("blur", () => {
    if (!smokeMode && !win.isDestroyed()) {
      win.hide();
    }
  });
  win.on("closed", options.onClosed);

  void win.loadURL(dataUrl).catch(() => {
    // Ignore ERR_ABORTED if quick-capture closes before load finishes.
  });
  return wrapBrowserWindow(win);
}
