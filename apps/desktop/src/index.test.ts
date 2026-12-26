import { APP_NAME, APP_VERSION } from "@x-guru/core";
import { describe, expect, it } from "vitest";
import { DESKTOP_APP_ID, DESKTOP_QUICK_CAPTURE_ACCELERATOR, getDesktopConfig } from "./index.js";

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
});
