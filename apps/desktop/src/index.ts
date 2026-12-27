import { APP_NAME, APP_VERSION } from "@x-guru/core";

export const DESKTOP_APP_ID = "com.xguru.desktop";
export const DESKTOP_QUICK_CAPTURE_ACCELERATOR = "CommandOrControl+Shift+X";

export interface DesktopConfig {
  readonly appId: string;
  readonly appName: string;
  readonly version: string;
  readonly quickCaptureAccelerator: string;
}

export function getDesktopConfig(): DesktopConfig {
  return {
    appId: DESKTOP_APP_ID,
    appName: APP_NAME,
    version: APP_VERSION,
    quickCaptureAccelerator: DESKTOP_QUICK_CAPTURE_ACCELERATOR,
  };
}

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
  createDesktopController,
  isAllowedExternalAuthUrl,
  isAllowedExternalUrl,
  isLocalAppOrigin,
  isWorkspaceRoute,
} from "./desktop-controller.js";
export {
  type TrayMenuAction,
  buildTrayMenuModel,
  formatMenuBarTitle,
  formatMenuBarTooltip,
  formatRemainingCompact,
  formatReplyCapBadge,
  isEligibleAuditionItem,
  pickPrimaryAudition,
} from "./hud-format.js";
export {
  type DesktopNotificationEngine,
  type NotificationDispatcher,
  createDesktopNotificationEngine,
} from "./notifications.js";
export {
  type DesktopResolvedPaths,
  type ResolveDesktopPathsOptions,
  resolveDesktopPaths,
} from "./paths.js";
export { renderQuickCaptureHtml } from "./quick-capture-html.js";
export { isQuickCapturePayload, submitQuickCaptureToServer } from "./quick-capture-service.js";
export {
  type AsyncSafeStorageAdapter,
  DESKTOP_AUTH_ENC_FILENAME,
  DESKTOP_SECRETS_FILENAME,
  type DesktopSafeSecretsStatus,
  type DesktopSafeSecretsStore,
  type SafeStorageBackend,
  SafeStorageCredentialStore,
  type SyncSafeStorageAdapter,
  createDesktopSafeSecretsStore,
  createSafeStorageCredentialStore,
} from "./safe-secrets.js";
export {
  DEFAULT_SPRINT_BLOCK_DURATION_MS,
  type SprintTimerController,
  type SprintTimerOptions,
  createSprintTimer,
} from "./sprint-timer.js";
export {
  type LocalServerMonitor,
  type LocalServerMonitorOptions,
  type ParsedSseFrame,
  type SseFrameAccumulator,
  createLocalServerMonitor,
  createSseFrameAccumulator,
  fetchDesktopLiveState,
} from "./sse-monitor.js";
export { createTrayIconDataUrl, createTrayIconPngBuffer } from "./tray-icon.js";
export type {
  ActiveSprintTimerState,
  DesktopAuditionItem,
  DesktopLiveSnapshot,
  DesktopLiveState,
  DesktopNotificationPayload,
  DesktopWorkspaceRoute,
  QuickCaptureContext,
  QuickCaptureResult,
  QuickCaptureStoryPayload,
  QuickCaptureSubmitPayload,
  QuickCaptureTarget,
  QuickCaptureTomorrowLinePayload,
  SpacedQueueReminderItem,
  SprintBlockSnapshot,
} from "./types.js";
