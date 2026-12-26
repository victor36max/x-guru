import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { describe, expect, it } from "vitest";
import {
  DESKTOP_APP_ID,
  DESKTOP_QUICK_CAPTURE_ACCELERATOR,
  getDesktopConfig,
  isAllowedExternalUrl,
  isLocalAppOrigin,
  isWorkspaceRoute,
} from "./index.js";

describe("@x-guru/desktop", () => {
  it("returns expected desktop identity and global quick-capture accelerator", () => {
    expect(DESKTOP_APP_ID).toBe("com.xguru.desktop");
    expect(DESKTOP_QUICK_CAPTURE_ACCELERATOR).toBe("CommandOrControl+Shift+X");
    expect(getDesktopConfig()).toStrictEqual({
      appId: DESKTOP_APP_ID,
      appName: APP_NAME,
      version: APP_VERSION,
      quickCaptureAccelerator: DESKTOP_QUICK_CAPTURE_ACCELERATOR,
    });
  });

  it("validates workspace routes, local origin, and external URLs", () => {
    expect(isWorkspaceRoute("/")).toBe(true);
    expect(isWorkspaceRoute("/studio")).toBe(true);
    expect(isWorkspaceRoute("/evil")).toBe(false);
    expect(isWorkspaceRoute(42)).toBe(false);
    expect(isLocalAppOrigin("http://127.0.0.1:4567/studio", "http://127.0.0.1:4567/")).toBe(true);
    expect(isLocalAppOrigin("https://x.com/intent/tweet", "http://127.0.0.1:4567/")).toBe(false);
    expect(isLocalAppOrigin("not-a-url", "http://127.0.0.1:4567/")).toBe(false);
    expect(isAllowedExternalUrl("https://x.com/intent/tweet")).toBe(true);
    expect(isAllowedExternalUrl("file:///etc/passwd")).toBe(false);
  });
});
