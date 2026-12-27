export interface XGuruDesktopBridge {
  readonly isDesktop?: boolean;
  readonly openExternalAuthUrl?: (url: string) => Promise<void> | void;
  readonly onOpenAskAgent?: (listener: () => void) => (() => void) | void;
}

declare global {
  interface Window {
    readonly xguruDesktop?: XGuruDesktopBridge;
  }
}
