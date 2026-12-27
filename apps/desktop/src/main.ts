import { startServer } from "@x-guru/server/server";
import {
  Menu,
  Notification,
  Tray,
  app,
  globalShortcut,
  ipcMain,
  nativeImage,
  safeStorage,
  shell,
} from "electron";
import {
  type DesktopController,
  type DesktopPlatformAdapter,
  type ManagedTray,
  createDesktopController,
} from "./desktop-controller.js";
import { DESKTOP_QUICK_CAPTURE_ACCELERATOR } from "./index.js";
import { runSmokeVerification } from "./main-smoke.js";
import {
  createElectronMainWindow,
  createElectronQuickCaptureWindow,
  toElectronMenuTemplate,
} from "./main-windows.js";
import { resolveDesktopPaths } from "./paths.js";
import { createTrayIconDataUrl } from "./tray-icon.js";
import type { DesktopNotificationPayload, DesktopWorkspaceRoute } from "./types.js";

export { runSmokeVerification };

function createElectronTray(): ManagedTray {
  const icon = nativeImage.createFromDataURL(createTrayIconDataUrl(18));
  if (process.platform === "darwin") {
    icon.setTemplateImage(true);
  }
  const tray = new Tray(icon);
  return {
    setTitle: (title) => {
      if (process.platform === "darwin") {
        tray.setTitle(` ${title}`, { fontType: "monospacedDigit" });
      }
    },
    setToolTip: (tooltip) => {
      tray.setToolTip(tooltip);
    },
    setContextMenu: (items, onAction) => {
      tray.setContextMenu(Menu.buildFromTemplate(toElectronMenuTemplate(items, onAction)));
    },
    destroy: () => {
      if (!tray.isDestroyed()) {
        tray.destroy();
      }
    },
  };
}

function showElectronNotification(
  payload: DesktopNotificationPayload,
  onClick: (route: DesktopWorkspaceRoute) => void,
): void {
  if (!Notification.isSupported()) {
    return;
  }
  const notification = new Notification({
    title: payload.title,
    body: payload.body,
    silent: false,
  });
  notification.on("click", () => {
    onClick(payload.route);
  });
  notification.show();
}

function createElectronSafeStorageAdapter(): DesktopPlatformAdapter["safeStorage"] {
  return {
    isAsyncEncryptionAvailable: () => safeStorage.isAsyncEncryptionAvailable(),
    encryptStringAsync: (plainText) => safeStorage.encryptStringAsync(plainText),
    decryptStringAsync: (encrypted) => safeStorage.decryptStringAsync(encrypted),
  };
}

const startEmbeddedLocalServer: DesktopPlatformAdapter["startLocalServer"] = ({
  dataDir,
  webDistDir,
  migrationsFolder,
  skillsDir,
  credentialStore,
}) =>
  startServer({
    hostname: "127.0.0.1",
    port: 0,
    contextOptions: {
      dataDir,
      webDistDir,
      migrationsFolder,
      skillsDir,
      credentialStore,
      env: process.env,
    },
  });

export function createElectronPlatformAdapter(): DesktopPlatformAdapter {
  const paths = resolveDesktopPaths({
    currentDir: import.meta.dirname,
    resourcesPath: process.resourcesPath,
    isPackaged: app.isPackaged,
    env: process.env,
  });
  const smokeMode = process.env["XGURU_DESKTOP_SMOKE"] === "1";

  return {
    platform: process.platform,
    quickCaptureAccelerator: DESKTOP_QUICK_CAPTURE_ACCELERATOR,
    dataDir: paths.dataDir,
    webDistDir: paths.webDistDir,
    migrationsFolder: paths.migrationsFolder,
    skillsDir: paths.skillsDir,
    preloadPath: paths.preloadPath,
    startLocalServer: startEmbeddedLocalServer,
    createMainWindow: (options) => createElectronMainWindow(smokeMode, options),
    createQuickCaptureWindow: (options) => createElectronQuickCaptureWindow(smokeMode, options),
    createTray: () => createElectronTray(),
    showNotification: showElectronNotification,
    registerGlobalShortcut: (accelerator, handler) => globalShortcut.register(accelerator, handler),
    unregisterAllShortcuts: () => {
      globalShortcut.unregisterAll();
    },
    registerIpcHandler: (channel, handler) => {
      ipcMain.handle(channel, (_event, arg: unknown) => handler(arg));
    },
    removeIpcHandler: (channel) => {
      ipcMain.removeHandler(channel);
    },
    openExternal: (url) => shell.openExternal(url),
    quitApp: () => {
      app.quit();
    },
    safeStorage: createElectronSafeStorageAdapter(),
  };
}

export function isElectronRuntime(
  versions: NodeJS.ProcessVersions = process.versions,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return typeof versions.electron === "string" && env["VITEST"] === undefined;
}

export interface ElectronAppLifecycleHost {
  on(event: "activate", listener: () => void): unknown;
  on(event: "before-quit", listener: (event: { preventDefault(): void }) => void): unknown;
  on(event: "window-all-closed", listener: () => void): unknown;
  quit(): void;
}

export function bindElectronAppLifecycle(
  appHost: ElectronAppLifecycleHost,
  controller: Pick<DesktopController, "focusMainWindow" | "stop">,
  platform: NodeJS.Platform = process.platform,
): void {
  let quitting = false;

  appHost.on("activate", () => {
    controller.focusMainWindow();
  });

  appHost.on("before-quit", (event) => {
    if (quitting) {
      return;
    }
    event.preventDefault();
    quitting = true;
    void controller.stop().finally(() => {
      appHost.quit();
    });
  });

  appHost.on("window-all-closed", () => {
    if (platform !== "darwin") {
      appHost.quit();
    }
  });
}

/* v8 ignore start -- Direct Electron boot is verified by macOS Electron smoke test */
async function bootElectronApp(): Promise<void> {
  const controller = createDesktopController(createElectronPlatformAdapter());
  const started = await controller.start();

  bindElectronAppLifecycle(app, controller);

  if (process.env["XGURU_DESKTOP_SMOKE"] === "1") {
    try {
      await runSmokeVerification(controller, started, (code) => {
        app.exit(code);
      });
    } catch (error) {
      console.error(error);
      await controller.stop();
      app.exit(1);
    }
  }
}

if (isElectronRuntime() && app !== undefined) {
  app.once("ready", () => {
    void bootElectronApp();
  });
}
/* v8 ignore stop */
