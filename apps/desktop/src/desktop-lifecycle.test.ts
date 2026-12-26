import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
  app: { isPackaged: false, on: () => {}, quit: () => {}, exit: () => {} },
  BrowserWindow: vi.fn<() => void>(),
  Tray: vi.fn<() => void>(),
  Notification: { isSupported: () => false },
  Menu: { buildFromTemplate: (t: unknown) => t },
  nativeImage: { createFromDataURL: () => ({ setTemplateImage: () => {} }) },
  screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }) },
  globalShortcut: { register: () => true, unregisterAll: () => {} },
  ipcMain: { handle: () => {}, removeHandler: () => {} },
  shell: { openExternal: () => Promise.resolve() },
  safeStorage: {
    isAsyncEncryptionAvailable: () => Promise.resolve(false),
    encryptStringAsync: () => Promise.resolve(Buffer.alloc(0)),
    decryptStringAsync: () => Promise.resolve({ shouldReEncrypt: false, result: "" }),
  },
}));

import { type ElectronAppLifecycleHost, bindElectronAppLifecycle } from "./main.js";

class FakeAppHost implements ElectronAppLifecycleHost {
  quitCalls = 0;
  private readonly listeners = new Map<string, (event: { preventDefault(): void }) => void>();

  on(event: "activate", listener: () => void): this;
  on(event: "before-quit", listener: (event: { preventDefault(): void }) => void): this;
  on(event: "window-all-closed", listener: () => void): this;
  on(event: string, listener: (event: { preventDefault(): void }) => void): this {
    this.listeners.set(event, listener);
    return this;
  }

  trigger(event: "activate" | "window-all-closed"): void;
  trigger(event: "before-quit", payload: { preventDefault(): void }): void;
  trigger(event: string, payload?: { preventDefault(): void }): void {
    this.listeners.get(event)?.(payload ?? { preventDefault: () => {} });
  }

  quit(): void {
    this.quitCalls += 1;
  }
}

describe("Electron app lifecycle — macOS before-quit & activate", () => {
  it("awaits async stop on before-quit and focuses main window on activate without reload", async () => {
    const host = new FakeAppHost();
    const focusMainWindow = vi.fn<() => void>();
    let resolveStop: (() => void) | undefined;
    const stop = vi.fn<() => Promise<void>>(
      () =>
        new Promise<void>((resolve) => {
          resolveStop = resolve;
        }),
    );

    bindElectronAppLifecycle(host, { focusMainWindow, stop }, "darwin");

    host.trigger("activate");
    expect(focusMainWindow).toHaveBeenCalledOnce();
    host.trigger("window-all-closed");
    expect(host.quitCalls).toBe(0);

    const firstPrevent = vi.fn<() => void>();
    host.trigger("before-quit", { preventDefault: firstPrevent });
    expect(firstPrevent).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
    expect(host.quitCalls).toBe(0);

    const secondPrevent = vi.fn<() => void>();
    host.trigger("before-quit", { preventDefault: secondPrevent });
    expect(secondPrevent).not.toHaveBeenCalled();

    resolveStop?.();
    await vi.waitFor(() => {
      expect(host.quitCalls).toBe(1);
    });
  });
});

describe("Electron app lifecycle — non-darwin window-all-closed", () => {
  it("quits cleanly on window-all-closed outside macOS", () => {
    const host = new FakeAppHost();
    bindElectronAppLifecycle(
      host,
      { focusMainWindow: () => {}, stop: () => Promise.resolve() },
      "linux",
    );
    host.trigger("window-all-closed");
    expect(host.quitCalls).toBe(1);
  });
});
