import { APP_NAME, APP_VERSION } from "@x-guru/core";

export const DESKTOP_APP_ID = "sh.gosupersonic.xguru";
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
