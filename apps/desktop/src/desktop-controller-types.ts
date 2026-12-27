import type { CredentialStore } from "@x-guru/server/ai";
import type { StartedServer } from "@x-guru/server/server";
import type { TrayMenuAction } from "./hud-format.js";
import type { AsyncSafeStorageAdapter, DesktopSafeSecretsStatus } from "./safe-secrets.js";
import type {
  DesktopLiveState,
  DesktopNotificationPayload,
  DesktopWorkspaceRoute,
  QuickCaptureContext,
  QuickCaptureResult,
} from "./types.js";

export const DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT = "xguru:quick-capture:submit";
export const DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT = "xguru:quick-capture:context";
export const DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE = "xguru:quick-capture:close";
export const DESKTOP_NAVIGATE_CHANNEL = "xguru:navigate";
export const DESKTOP_SAFE_SECRETS_STATUS_CHANNEL = "xguru:safe-secrets:status";
export const DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL = "xguru:open-external-auth-url";
export const DESKTOP_OPEN_ASK_AGENT_CHANNEL = "xguru:open-ask-agent";

export interface ManagedWindow {
  loadURL(url: string): Promise<void>;
  show(): void;
  hide(): void;
  focus(): void;
  close(): void;
  isVisible(): boolean;
  isDestroyed(): boolean;
  waitForLoad?(): Promise<void>;
  executeJavaScript?(code: string): Promise<unknown>;
  send?(channel: string, payload?: unknown): void;
}

export interface ManagedTray {
  setTitle(title: string): void;
  setToolTip(tooltip: string): void;
  setContextMenu(items: readonly TrayMenuAction[], onAction: (item: TrayMenuAction) => void): void;
  destroy(): void;
}

export interface DesktopPlatformAdapter {
  readonly platform: NodeJS.Platform;
  readonly quickCaptureAccelerator: string;
  readonly dataDir: string;
  readonly webDistDir: string;
  readonly migrationsFolder: string | undefined;
  readonly skillsDir?: string;
  readonly preloadPath: string;
  readonly fetchFn?: typeof fetch;
  readonly now?: () => number;
  readonly sprintBlockDurationMs?: number;
  readonly tickIntervalMs?: number;
  startLocalServer(options: {
    readonly dataDir: string;
    readonly webDistDir: string;
    readonly migrationsFolder: string | undefined;
    readonly skillsDir?: string;
    readonly credentialStore?: CredentialStore;
  }): Promise<StartedServer>;
  createMainWindow(options: {
    readonly preloadPath: string;
    readonly initialUrl: string;
    readonly onExternalUrl: (url: string) => void;
    readonly onClosed: () => void;
  }): ManagedWindow;
  createQuickCaptureWindow(options: {
    readonly preloadPath: string;
    readonly htmlContent: string;
    readonly onClosed: () => void;
  }): ManagedWindow;
  createTray(): ManagedTray | null;
  showNotification(
    payload: DesktopNotificationPayload,
    onClick: (route: DesktopWorkspaceRoute) => void,
  ): void;
  registerGlobalShortcut(accelerator: string, handler: () => void): boolean;
  unregisterAllShortcuts(): void;
  registerIpcHandler(channel: string, handler: (arg: unknown) => unknown): void;
  removeIpcHandler(channel: string): void;
  openExternal(url: string): Promise<void>;
  quitApp(): void;
  safeStorage: AsyncSafeStorageAdapter;
}

export interface DesktopController {
  start(): Promise<{
    readonly serverUrl: string;
    readonly port: number;
    readonly shortcutRegistered: boolean;
  }>;
  navigate(route: DesktopWorkspaceRoute): Promise<void>;
  focusMainWindow(): void;
  openAskAgent(): Promise<void>;
  toggleQuickCapture(): Promise<void>;
  verifyQuickCapturePreload(): Promise<boolean>;
  closeQuickCapture(): void;
  startSprintBlock(blockNumber: 1 | 2 | 3): void;
  stopSprintBlock(): void;
  tick(): void;
  getHudTitle(): string;
  getLiveState(): DesktopLiveState | null;
  getQuickCaptureContext(): QuickCaptureContext;
  submitQuickCapture(rawPayload: unknown): Promise<QuickCaptureResult>;
  getSafeSecretsStatus(): Promise<DesktopSafeSecretsStatus>;
  stop(): Promise<void>;
}

const ALLOWED_WORKSPACE_ROUTES: ReadonlySet<string> = new Set([
  "/",
  "/studio",
  "/radar",
  "/vault",
  "/lab",
  "/settings",
]);

export function isWorkspaceRoute(value: unknown): value is DesktopWorkspaceRoute {
  return typeof value === "string" && ALLOWED_WORKSPACE_ROUTES.has(value);
}

export function isLocalAppOrigin(candidateUrl: string, localOrigin: string): boolean {
  try {
    return new URL(candidateUrl).origin === new URL(localOrigin).origin;
  } catch {
    return false;
  }
}

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1"]);

/**
 * Strict allowlist for external OAuth / browser URLs opened from X-Guru Desktop:
 * permits only `https:` (with a hostname) or loopback `http://localhost` / `http://127.0.0.1`,
 * rejecting `file:`, `javascript:`, `data:`, non-loopback `http:`, embedded credentials,
 * and custom URI schemes.
 */
export function isAllowedExternalAuthUrl(candidateUrl: unknown): candidateUrl is string {
  if (typeof candidateUrl !== "string" || candidateUrl.trim().length === 0) {
    return false;
  }
  try {
    const parsed = new URL(candidateUrl);
    if (parsed.username.length > 0 || parsed.password.length > 0) {
      return false;
    }
    if (parsed.protocol === "https:") {
      return parsed.hostname.length > 0;
    }
    if (parsed.protocol === "http:") {
      return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
    }
    return false;
  } catch {
    return false;
  }
}

export function isAllowedExternalUrl(candidateUrl: string): boolean {
  return isAllowedExternalAuthUrl(candidateUrl);
}
