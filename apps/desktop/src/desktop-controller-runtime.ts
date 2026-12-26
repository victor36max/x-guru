import type { StartedServer } from "@x-guru/server/server";
import {
  DESKTOP_NAVIGATE_CHANNEL,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT,
  DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT,
  DESKTOP_SAFE_SECRETS_STATUS_CHANNEL,
  type DesktopPlatformAdapter,
  type ManagedTray,
  type ManagedWindow,
  isAllowedExternalUrl,
  isWorkspaceRoute,
} from "./desktop-controller-types.js";
import {
  type TrayMenuAction,
  buildTrayMenuModel,
  formatMenuBarTitle,
  formatMenuBarTooltip,
  isEligibleAuditionItem,
} from "./hud-format.js";
import type { DesktopNotificationEngine } from "./notifications.js";
import { renderQuickCaptureHtml } from "./quick-capture-html.js";
import { isQuickCapturePayload, submitQuickCaptureToServer } from "./quick-capture-service.js";
import type { DesktopSafeSecretsStore } from "./safe-secrets.js";
import type { SprintTimerController } from "./sprint-timer.js";
import type { LocalServerMonitor } from "./sse-monitor.js";
import type {
  DesktopLiveState,
  DesktopWorkspaceRoute,
  QuickCaptureContext,
  QuickCaptureResult,
} from "./types.js";

export interface ControllerRuntime {
  readonly adapter: DesktopPlatformAdapter;
  readonly fetchFn: typeof fetch;
  readonly nowFn: () => number;
  readonly tickIntervalMs: number;
  readonly safeSecrets: DesktopSafeSecretsStore;
  readonly notifications: DesktopNotificationEngine;
  readonly sprintTimer: SprintTimerController;
  server: StartedServer | null;
  serverUrl: string;
  mainWindow: ManagedWindow | null;
  quickCaptureWindow: ManagedWindow | null;
  tray: ManagedTray | null;
  monitor: LocalServerMonitor | null;
  tickTimer: ReturnType<typeof setInterval> | null;
  liveState: DesktopLiveState | null;
  lastHudTitle: string;
  lastTooltip: string;
  lastTrayMenuSignature: string;
  stopped: boolean;
}

export async function persistSprintBlockCompletion(
  rt: ControllerRuntime,
  blockNumber: 1 | 2 | 3,
): Promise<void> {
  if (rt.serverUrl.length === 0) {
    return;
  }
  const patch: Record<string, boolean> =
    blockNumber === 1
      ? { block1Completed: true }
      : blockNumber === 2
        ? { block2Completed: true }
        : { block3Completed: true };
  try {
    await rt.fetchFn(`${rt.serverUrl}/api/today/sprint`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  } catch {
    // Non-fatal: local server may be shutting down.
  }
}

export function ensureMainWindow(
  rt: ControllerRuntime,
  initialRoute: DesktopWorkspaceRoute = "/",
): ManagedWindow {
  if (rt.mainWindow !== null && !rt.mainWindow.isDestroyed()) {
    return rt.mainWindow;
  }
  rt.mainWindow = rt.adapter.createMainWindow({
    preloadPath: rt.adapter.preloadPath,
    initialUrl: `${rt.serverUrl}${initialRoute}`,
    onExternalUrl: (url) => {
      if (isAllowedExternalUrl(url)) {
        void rt.adapter.openExternal(url);
      }
    },
    onClosed: () => {
      rt.mainWindow = null;
    },
  });
  return rt.mainWindow;
}

export async function navigateWindow(
  rt: ControllerRuntime,
  route: DesktopWorkspaceRoute,
): Promise<void> {
  if (rt.serverUrl.length === 0) {
    return;
  }
  const win = ensureMainWindow(rt, route);
  await win.loadURL(`${rt.serverUrl}${route}`);
  win.show();
  win.focus();
}

export function focusOrCreateMainWindow(rt: ControllerRuntime): void {
  if (rt.mainWindow !== null && !rt.mainWindow.isDestroyed()) {
    rt.mainWindow.show();
    rt.mainWindow.focus();
    return;
  }
  if (rt.serverUrl.length === 0) {
    return;
  }
  const win = ensureMainWindow(rt, "/");
  win.show();
  win.focus();
}

const QUICK_CAPTURE_PRELOAD_PROBE_SCRIPT =
  '(() => !window.xguruDesktop || window.xguruDesktop.isDesktop !== true ? Promise.resolve(false) : window.xguruDesktop.getQuickCaptureContext().then((ctx) => typeof ctx?.dailyReplyCount === "number" && typeof ctx?.tomorrowLinesCount === "number", () => false))()';

export async function verifyQuickCapturePreload(rt: ControllerRuntime): Promise<boolean> {
  const win = rt.quickCaptureWindow;
  if (win === null || win.isDestroyed() || win.executeJavaScript === undefined) {
    return false;
  }
  try {
    await win.waitForLoad?.();
    return (await win.executeJavaScript(QUICK_CAPTURE_PRELOAD_PROBE_SCRIPT)) === true;
  } catch {
    return false;
  }
}

export function toggleQuickCaptureWindow(rt: ControllerRuntime): Promise<void> {
  if (
    rt.quickCaptureWindow !== null &&
    !rt.quickCaptureWindow.isDestroyed() &&
    rt.quickCaptureWindow.isVisible()
  ) {
    rt.quickCaptureWindow.hide();
    return Promise.resolve();
  }
  if (rt.quickCaptureWindow === null || rt.quickCaptureWindow.isDestroyed()) {
    rt.quickCaptureWindow = rt.adapter.createQuickCaptureWindow({
      preloadPath: rt.adapter.preloadPath,
      htmlContent: renderQuickCaptureHtml(),
      onClosed: () => {
        rt.quickCaptureWindow = null;
      },
    });
  }
  rt.quickCaptureWindow.show();
  rt.quickCaptureWindow.focus();
  return Promise.resolve();
}

export function refreshTrayHud(rt: ControllerRuntime): void {
  const nowMs = rt.nowFn();
  const sprintState = rt.sprintTimer.tick(nowMs);
  const title = formatMenuBarTitle(rt.liveState, sprintState, nowMs);
  const tooltip = formatMenuBarTooltip(rt.liveState, sprintState, nowMs);

  const titleChanged = title !== rt.lastHudTitle;
  rt.lastHudTitle = title;
  if (rt.tray === null) {
    return;
  }
  if (titleChanged) {
    rt.tray.setTitle(title);
  }
  if (tooltip !== rt.lastTooltip) {
    rt.lastTooltip = tooltip;
    rt.tray.setToolTip(tooltip);
  }
  const menuItems = buildTrayMenuModel(rt.liveState, sprintState, nowMs);
  const menuSignature = JSON.stringify(menuItems);
  if (menuSignature !== rt.lastTrayMenuSignature) {
    rt.lastTrayMenuSignature = menuSignature;
    rt.tray.setContextMenu(menuItems, (item) => {
      handleTrayAction(rt, item);
    });
  }
}

function handleTrayAction(rt: ControllerRuntime, item: TrayMenuAction): void {
  if (item.id === "quick-capture") {
    void toggleQuickCaptureWindow(rt);
    return;
  }
  if (item.id === "sprint-stop") {
    rt.sprintTimer.stop();
    refreshTrayHud(rt);
    return;
  }
  if (item.sprintBlock !== undefined) {
    rt.sprintTimer.startBlock(item.sprintBlock);
    refreshTrayHud(rt);
    return;
  }
  if (item.route !== undefined) {
    void navigateWindow(rt, item.route);
    return;
  }
  if (item.id === "quit") {
    rt.adapter.quitApp();
  }
}

export function handleLiveStateUpdate(rt: ControllerRuntime, nextState: DesktopLiveState): void {
  rt.liveState = nextState;
  if (nextState.sprint !== null) {
    const { block1Completed, block2Completed, block3Completed, sprintDate } = nextState.sprint;
    const done = ([1, 2, 3] as const).filter(
      (n) =>
        (n === 1 && block1Completed) ||
        (n === 2 && block2Completed) ||
        (n === 3 && block3Completed),
    );
    rt.sprintTimer.syncCompletedBlocks(done, sprintDate);
  }
  rt.notifications.evaluateState(nextState, rt.nowFn());
  refreshTrayHud(rt);
}

export function readQuickCaptureContext(rt: ControllerRuntime): QuickCaptureContext {
  return {
    tomorrowLinesCount: rt.liveState?.sprint?.tomorrowLinesCount ?? 0,
    dailyReplyCount: rt.liveState?.snapshot.dailyReplyCap.count ?? 0,
    xApiEnabled: rt.liveState?.snapshot.xApiEnabled ?? false,
    activeAuditionCount:
      rt.liveState?.snapshot.activeAuditions.filter(isEligibleAuditionItem).length ?? 0,
  };
}

export async function submitQuickCapture(
  rt: ControllerRuntime,
  rawPayload: unknown,
): Promise<QuickCaptureResult> {
  if (!isQuickCapturePayload(rawPayload)) {
    return {
      ok: false,
      target: "tomorrow_line",
      message: "Quick capture only saves to Tomorrow's 3 Lines or Story Bank.",
    };
  }
  const result = await submitQuickCaptureToServer(rt.serverUrl, rawPayload, rt.fetchFn);
  if (result.ok && rt.monitor !== null) {
    await rt.monitor.refreshNow();
  }
  return result;
}

export function registerIpcHandlers(rt: ControllerRuntime): void {
  rt.adapter.registerIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT, (arg) =>
    submitQuickCapture(rt, arg),
  );
  rt.adapter.registerIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT, () =>
    readQuickCaptureContext(rt),
  );
  rt.adapter.registerIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE, () => {
    if (rt.quickCaptureWindow !== null && !rt.quickCaptureWindow.isDestroyed()) {
      rt.quickCaptureWindow.hide();
    }
    return { ok: true };
  });
  rt.adapter.registerIpcHandler(DESKTOP_NAVIGATE_CHANNEL, async (arg) => {
    if (isWorkspaceRoute(arg)) {
      await navigateWindow(rt, arg);
      return { ok: true, route: arg };
    }
    return { ok: false };
  });
  rt.adapter.registerIpcHandler(DESKTOP_SAFE_SECRETS_STATUS_CHANNEL, () =>
    rt.safeSecrets.getStatus(),
  );
}

export function removeIpcHandlers(adapter: DesktopPlatformAdapter): void {
  adapter.removeIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT);
  adapter.removeIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT);
  adapter.removeIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE);
  adapter.removeIpcHandler(DESKTOP_NAVIGATE_CHANNEL);
  adapter.removeIpcHandler(DESKTOP_SAFE_SECRETS_STATUS_CHANNEL);
}
