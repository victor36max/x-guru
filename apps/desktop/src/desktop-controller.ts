import {
  type ControllerRuntime,
  ensureMainWindow,
  focusOrCreateMainWindow,
  handleLiveStateUpdate,
  navigateWindow,
  openAskAgentInMainWindow,
  persistSprintBlockCompletion,
  readQuickCaptureContext,
  refreshTrayHud,
  submitQuickCapture,
  toggleQuickCaptureWindow,
  verifyQuickCapturePreload,
} from "./desktop-controller-runtime.js";
import {
  DESKTOP_NAVIGATE_CHANNEL,
  DESKTOP_OPEN_ASK_AGENT_CHANNEL,
  DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT,
  DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT,
  DESKTOP_SAFE_SECRETS_STATUS_CHANNEL,
  type DesktopController,
  type DesktopPlatformAdapter,
  type ManagedTray,
  type ManagedWindow,
  isAllowedExternalAuthUrl,
  isAllowedExternalUrl,
  isLocalAppOrigin,
  isWorkspaceRoute,
} from "./desktop-controller-types.js";
import { registerDesktopIpcHandlers, removeDesktopIpcHandlers } from "./desktop-ipc.js";
import { createDesktopNotificationEngine } from "./notifications.js";
import { renderQuickCaptureHtml } from "./quick-capture-html.js";
import { createDesktopSafeSecretsStore, createSafeStorageCredentialStore } from "./safe-secrets.js";
import { createSprintTimer } from "./sprint-timer.js";
import { createLocalServerMonitor } from "./sse-monitor.js";

export {
  DESKTOP_NAVIGATE_CHANNEL,
  DESKTOP_OPEN_ASK_AGENT_CHANNEL,
  DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT,
  DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT,
  DESKTOP_SAFE_SECRETS_STATUS_CHANNEL,
  type DesktopController,
  type DesktopPlatformAdapter,
  type ManagedTray,
  type ManagedWindow,
  isAllowedExternalAuthUrl,
  isAllowedExternalUrl,
  isLocalAppOrigin,
  isWorkspaceRoute,
};

function bindDesktopIpc(rt: ControllerRuntime): void {
  registerDesktopIpcHandlers({
    adapter: rt.adapter,
    submitQuickCapture: (arg) => submitQuickCapture(rt, arg),
    readQuickCaptureContext: () => readQuickCaptureContext(rt),
    closeQuickCapture: () => {
      if (rt.quickCaptureWindow !== null && !rt.quickCaptureWindow.isDestroyed()) {
        rt.quickCaptureWindow.hide();
      }
    },
    navigate: (route) => navigateWindow(rt, route),
    getSafeSecretsStatus: () => rt.safeSecrets.getStatus(),
  });
}

async function startRuntime(rt: ControllerRuntime) {
  rt.stopped = false;
  rt.server = await rt.adapter.startLocalServer({
    dataDir: rt.adapter.dataDir,
    webDistDir: rt.adapter.webDistDir,
    migrationsFolder: rt.adapter.migrationsFolder,
    skillsDir: rt.adapter.skillsDir,
    credentialStore: rt.credentialStore,
  });
  rt.serverUrl = `http://127.0.0.1:${String(rt.server.port)}`;
  bindDesktopIpc(rt);
  rt.tray = rt.adapter.createTray();
  const shortcutRegistered = rt.adapter.registerGlobalShortcut(
    rt.adapter.quickCaptureAccelerator,
    () => {
      void toggleQuickCaptureWindow(rt);
    },
  );
  ensureMainWindow(rt, "/");
  rt.monitor = createLocalServerMonitor({
    baseUrl: rt.serverUrl,
    fetchFn: rt.fetchFn,
    onState: (state) => {
      handleLiveStateUpdate(rt, state);
    },
  });
  await rt.monitor.refreshNow();
  rt.monitor.start();
  refreshTrayHud(rt);

  if (rt.tickIntervalMs > 0) {
    rt.tickTimer = setInterval(() => {
      if (rt.liveState !== null) {
        rt.notifications.evaluateState(rt.liveState, rt.nowFn());
      }
      refreshTrayHud(rt);
    }, rt.tickIntervalMs);
    rt.tickTimer.unref();
  }
  return { serverUrl: rt.serverUrl, port: rt.server.port, shortcutRegistered };
}

async function stopRuntime(rt: ControllerRuntime): Promise<void> {
  if (rt.stopped) {
    return;
  }
  rt.stopped = true;
  if (rt.tickTimer !== null) {
    clearInterval(rt.tickTimer);
    rt.tickTimer = null;
  }
  rt.adapter.unregisterAllShortcuts();
  removeDesktopIpcHandlers(rt.adapter);
  rt.monitor?.stop();
  rt.monitor = null;
  rt.tray?.destroy();
  rt.tray = null;
  if (rt.quickCaptureWindow !== null && !rt.quickCaptureWindow.isDestroyed()) {
    rt.quickCaptureWindow.close();
  }
  rt.quickCaptureWindow = null;
  if (rt.mainWindow !== null && !rt.mainWindow.isDestroyed()) {
    rt.mainWindow.close();
  }
  rt.mainWindow = null;
  if (rt.server !== null) {
    const toClose = rt.server;
    rt.server = null;
    await toClose.close();
  }
}

function attachSprintTimer(
  adapter: DesktopPlatformAdapter,
  nowFn: () => number,
  getRuntime: () => ControllerRuntime,
) {
  return createSprintTimer({
    blockDurationMs: adapter.sprintBlockDurationMs,
    now: nowFn,
    onBlockComplete: ({ blockNumber, completedBlocks, allSixtyMinutesDone }) => {
      const rt = getRuntime();
      const sprintDate =
        rt.liveState?.sprint?.sprintDate ?? new Date(nowFn()).toISOString().slice(0, 10);
      rt.notifications.notifySprintBlockComplete({
        sprintDate,
        blockNumber,
        completedBlocks,
        allSixtyMinutesDone,
        offlineAnchor: rt.liveState?.offlineAnchor ?? "",
      });
      void persistSprintBlockCompletion(rt, blockNumber);
      refreshTrayHud(rt);
    },
  });
}

function buildControllerRuntime(adapter: DesktopPlatformAdapter): ControllerRuntime {
  const nowFn = adapter.now ?? (() => Date.now());
  const rt: ControllerRuntime = {
    adapter,
    fetchFn: adapter.fetchFn ?? fetch,
    nowFn,
    tickIntervalMs: adapter.tickIntervalMs ?? 1000,
    safeSecrets: createDesktopSafeSecretsStore({
      dataDir: adapter.dataDir,
      safeStorage: adapter.safeStorage,
    }),
    credentialStore: createSafeStorageCredentialStore({
      dataDir: adapter.dataDir,
      safeStorage: adapter.safeStorage,
    }),
    renderQuickCaptureHtml,
    notifications: createDesktopNotificationEngine((payload) => {
      adapter.showNotification(payload, (route) => {
        void navigateWindow(rt, route);
      });
    }),
    sprintTimer: attachSprintTimer(adapter, nowFn, () => rt),
    server: null,
    serverUrl: "",
    mainWindow: null,
    quickCaptureWindow: null,
    tray: null,
    monitor: null,
    tickTimer: null,
    liveState: null,
    lastHudTitle: "",
    lastTooltip: "",
    lastTrayMenuSignature: "",
    stopped: false,
  };
  return rt;
}

export function createDesktopController(adapter: DesktopPlatformAdapter): DesktopController {
  const rt = buildControllerRuntime(adapter);
  return {
    start: () => startRuntime(rt),
    navigate: (route) => navigateWindow(rt, route),
    focusMainWindow: () => {
      focusOrCreateMainWindow(rt);
    },
    openAskAgent: () => openAskAgentInMainWindow(rt),
    toggleQuickCapture: () => toggleQuickCaptureWindow(rt),
    verifyQuickCapturePreload: () => verifyQuickCapturePreload(rt),
    closeQuickCapture: () => {
      if (rt.quickCaptureWindow !== null && !rt.quickCaptureWindow.isDestroyed()) {
        rt.quickCaptureWindow.hide();
      }
    },
    startSprintBlock: (blockNumber) => {
      rt.sprintTimer.startBlock(blockNumber);
      refreshTrayHud(rt);
    },
    stopSprintBlock: () => {
      rt.sprintTimer.stop();
      refreshTrayHud(rt);
    },
    tick: () => {
      if (rt.liveState !== null) {
        rt.notifications.evaluateState(rt.liveState, rt.nowFn());
      }
      refreshTrayHud(rt);
    },
    getHudTitle: () => rt.lastHudTitle,
    getLiveState: () => rt.liveState,
    getQuickCaptureContext: () => readQuickCaptureContext(rt),
    submitQuickCapture: (rawPayload) => submitQuickCapture(rt, rawPayload),
    getSafeSecretsStatus: () => rt.safeSecrets.getStatus(),
    stop: () => stopRuntime(rt),
  };
}
