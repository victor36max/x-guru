export interface XGuruDesktopBridge {
  readonly isDesktop?: boolean;
  readonly openExternalAuthUrl?: (url: string) => Promise<void> | void;
}

declare global {
  interface Window {
    readonly xguruDesktop?: XGuruDesktopBridge;
  }
}
