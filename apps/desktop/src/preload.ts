import { contextBridge, ipcRenderer } from "electron";
import {
  DESKTOP_NAVIGATE_CHANNEL,
  DESKTOP_OPEN_ASK_AGENT_CHANNEL,
  DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE,
  DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT,
  DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT,
  DESKTOP_SAFE_SECRETS_STATUS_CHANNEL,
  isAllowedExternalAuthUrl,
} from "./desktop-controller-types.js";
import type { DesktopSafeSecretsStatus } from "./safe-secrets.js";
import {
  type DesktopWorkspaceRoute,
  type QuickCaptureContext,
  type QuickCaptureResult,
  type QuickCaptureSubmitPayload,
  isPlainRecord,
} from "./types.js";

export interface DesktopPreloadBridge {
  readonly isDesktop: true;
  readonly platform: NodeJS.Platform;
  submitQuickCapture(payload: QuickCaptureSubmitPayload): Promise<QuickCaptureResult>;
  getQuickCaptureContext(): Promise<QuickCaptureContext>;
  closeQuickCapture(): Promise<void>;
  navigate(route: DesktopWorkspaceRoute): Promise<void>;
  getSafeSecretsStatus(): Promise<DesktopSafeSecretsStatus>;
  openExternalAuthUrl(url: string): Promise<void>;
  onOpenAskAgent(listener: () => void): () => void;
}

function parseQuickCaptureResult(raw: unknown): QuickCaptureResult {
  if (
    isPlainRecord(raw) &&
    typeof raw["ok"] === "boolean" &&
    (raw["target"] === "tomorrow_line" || raw["target"] === "story_bank") &&
    typeof raw["message"] === "string"
  ) {
    return {
      ok: raw["ok"],
      target: raw["target"],
      message: raw["message"],
      tomorrowLinesCount:
        typeof raw["tomorrowLinesCount"] === "number" ? raw["tomorrowLinesCount"] : undefined,
      storyId: typeof raw["storyId"] === "string" ? raw["storyId"] : undefined,
    };
  }
  return {
    ok: false,
    target: "tomorrow_line",
    message: "Unexpected quick-capture IPC response.",
  };
}

function parseQuickCaptureContext(raw: unknown): QuickCaptureContext {
  if (
    isPlainRecord(raw) &&
    typeof raw["tomorrowLinesCount"] === "number" &&
    typeof raw["dailyReplyCount"] === "number" &&
    typeof raw["xApiEnabled"] === "boolean" &&
    typeof raw["activeAuditionCount"] === "number"
  ) {
    return {
      tomorrowLinesCount: raw["tomorrowLinesCount"],
      dailyReplyCount: raw["dailyReplyCount"],
      xApiEnabled: raw["xApiEnabled"],
      activeAuditionCount: raw["activeAuditionCount"],
    };
  }
  return {
    tomorrowLinesCount: 0,
    dailyReplyCount: 0,
    xApiEnabled: false,
    activeAuditionCount: 0,
  };
}

function parseSafeSecretsStatus(raw: unknown): DesktopSafeSecretsStatus {
  if (
    isPlainRecord(raw) &&
    typeof raw["available"] === "boolean" &&
    typeof raw["filePath"] === "string" &&
    Array.isArray(raw["keyNames"])
  ) {
    return {
      available: raw["available"],
      filePath: raw["filePath"],
      keyNames: raw["keyNames"].filter((item): item is string => typeof item === "string"),
    };
  }
  return {
    available: false,
    filePath: "",
    keyNames: [],
  };
}

function createAskAgentEventHub(
  subscribe?: (channel: string, listener: () => void) => () => void,
): { readonly onOpenAskAgent: (listener: () => void) => () => void } {
  const listeners = new Set<() => void>();
  let pendingOpen = false;
  let boundToIpc = false;

  const ensureBound = () => {
    if (boundToIpc || subscribe === undefined) {
      return;
    }
    boundToIpc = true;
    subscribe(DESKTOP_OPEN_ASK_AGENT_CHANNEL, () => {
      if (listeners.size === 0) {
        pendingOpen = true;
        return;
      }
      for (const listener of listeners) {
        listener();
      }
    });
  };

  ensureBound();

  return {
    onOpenAskAgent: (listener) => {
      ensureBound();
      listeners.add(listener);
      if (pendingOpen) {
        pendingOpen = false;
        listener();
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function createDesktopPreloadBridge(
  invoke: (channel: string, arg?: unknown) => Promise<unknown>,
  platform: NodeJS.Platform = process.platform,
  subscribe?: (channel: string, listener: () => void) => () => void,
): DesktopPreloadBridge {
  const askAgentHub = createAskAgentEventHub(subscribe);
  return {
    isDesktop: true,
    platform,
    submitQuickCapture: async (payload) =>
      parseQuickCaptureResult(await invoke(DESKTOP_QUICK_CAPTURE_CHANNEL_SUBMIT, payload)),
    getQuickCaptureContext: async () =>
      parseQuickCaptureContext(await invoke(DESKTOP_QUICK_CAPTURE_CHANNEL_CONTEXT)),
    closeQuickCapture: async () => {
      await invoke(DESKTOP_QUICK_CAPTURE_CHANNEL_CLOSE);
    },
    navigate: async (route) => {
      await invoke(DESKTOP_NAVIGATE_CHANNEL, route);
    },
    getSafeSecretsStatus: async () =>
      parseSafeSecretsStatus(await invoke(DESKTOP_SAFE_SECRETS_STATUS_CHANNEL)),
    openExternalAuthUrl: async (url) => {
      if (!isAllowedExternalAuthUrl(url)) {
        throw new Error(
          "Blocked external auth URL: only https: or loopback http://localhost / http://127.0.0.1 URLs are permitted.",
        );
      }
      const raw = await invoke(DESKTOP_OPEN_EXTERNAL_AUTH_URL_CHANNEL, url);
      if (isPlainRecord(raw) && raw["ok"] === false) {
        const message =
          typeof raw["error"] === "string" ? raw["error"] : "Could not open external auth URL.";
        throw new Error(message);
      }
    },
    onOpenAskAgent: askAgentHub.onOpenAskAgent,
  };
}

/* v8 ignore start -- Electron sandboxed preload registration executes inside Electron renderer */
if (contextBridge !== undefined && ipcRenderer !== undefined) {
  contextBridge.exposeInMainWorld(
    "xguruDesktop",
    createDesktopPreloadBridge(
      (channel, arg) => ipcRenderer.invoke(channel, arg),
      process.platform,
      (channel, listener) => {
        const wrapped = () => {
          listener();
        };
        ipcRenderer.on(channel, wrapped);
        return () => {
          ipcRenderer.removeListener(channel, wrapped);
        };
      },
    ),
  );
}
/* v8 ignore stop */
