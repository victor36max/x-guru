import {
  DESKTOP_NAVIGATE_CHANNEL,
  DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT,
  DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT,
  DESKTOP_SAFE_SECRETS_STATUS_CHANNEL,
  type DesktopPlatformAdapter,
  isAllowedExternalAuthUrl,
  isWorkspaceRoute,
} from "./desktop-controller-types.js";
import type { DesktopSafeSecretsStatus } from "./safe-secrets.js";
import type { DesktopWorkspaceRoute, QuickCaptureContext, QuickCaptureResult } from "./types.js";

export interface DesktopIpcBridgeTarget {
  readonly adapter: DesktopPlatformAdapter;
  readonly submitQuickCapture: (arg: unknown) => Promise<QuickCaptureResult>;
  readonly readQuickCaptureContext: () => QuickCaptureContext;
  readonly closeQuickCapture: () => void;
  readonly navigate: (route: DesktopWorkspaceRoute) => Promise<void>;
  readonly getSafeSecretsStatus: () => Promise<DesktopSafeSecretsStatus>;
}

const BLOCKED_AUTH_URL_MESSAGE =
  "Blocked external auth URL: only https: or loopback http://localhost / http://127.0.0.1 URLs are permitted.";

export function registerDesktopIpcHandlers(target: DesktopIpcBridgeTarget): void {
  target.adapter.registerIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT, (arg) =>
    target.submitQuickCapture(arg),
  );
  target.adapter.registerIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT, () =>
    target.readQuickCaptureContext(),
  );
  target.adapter.registerIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE, () => {
    target.closeQuickCapture();
    return { ok: true };
  });
  target.adapter.registerIpcHandler(DESKTOP_NAVIGATE_CHANNEL, async (arg) => {
    if (isWorkspaceRoute(arg)) {
      await target.navigate(arg);
      return { ok: true, route: arg };
    }
    return { ok: false };
  });
  target.adapter.registerIpcHandler(DESKTOP_SAFE_SECRETS_STATUS_CHANNEL, () =>
    target.getSafeSecretsStatus(),
  );
  target.adapter.registerIpcHandler(DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL, async (arg) => {
    if (!isAllowedExternalAuthUrl(arg)) {
      return { ok: false, error: BLOCKED_AUTH_URL_MESSAGE };
    }
    await target.adapter.openExternal(arg);
    return { ok: true };
  });
}

export function removeDesktopIpcHandlers(adapter: DesktopPlatformAdapter): void {
  adapter.removeIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT);
  adapter.removeIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT);
  adapter.removeIpcHandler(DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE);
  adapter.removeIpcHandler(DESKTOP_NAVIGATE_CHANNEL);
  adapter.removeIpcHandler(DESKTOP_SAFE_SECRETS_STATUS_CHANNEL);
  adapter.removeIpcHandler(DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL);
}
