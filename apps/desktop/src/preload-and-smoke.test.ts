import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { DesktopController } from "./desktop-controller.js";
import { runSmokeVerification } from "./main-smoke.js";

vi.mock("electron", () => ({
  contextBridge: undefined,
  ipcRenderer: undefined,
}));

import { createDesktopPreloadBridge } from "./preload.js";

function respondPreloadIpc(channel: string): Promise<unknown> {
  const responses: Record<string, unknown> = {
    "xguru:quick-capture:submit": {
      ok: true,
      target: "tomorrow_line",
      message: "Saved",
      tomorrowLinesCount: 2,
    },
    "xguru:quick-capture:context": {
      tomorrowLinesCount: 2,
      dailyReplyCount: 10,
      xApiEnabled: false,
      activeAuditionCount: 1,
    },
    "xguru:safe-secrets:status": {
      available: true,
      filePath: "/tmp/secrets.enc.json",
      keyNames: ["xapi"],
    },
  };
  return Promise.resolve(responses[channel] ?? { ok: true });
}

describe("Sandboxed preload bridge", () => {
  it("exposes a type-safe preload bridge with resilient IPC response parsing", async () => {
    const invoked: string[] = [];
    const bridge = createDesktopPreloadBridge((ch) => {
      invoked.push(ch);
      return respondPreloadIpc(ch);
    }, "darwin");

    expect(bridge.isDesktop).toBe(true);
    expect(
      await bridge.submitQuickCapture({ target: "tomorrow_line", line: "Test" }),
    ).toMatchObject({ ok: true });
    expect(await bridge.getQuickCaptureContext()).toMatchObject({ dailyReplyCount: 10 });
    expect(await bridge.getSafeSecretsStatus()).toMatchObject({ available: true });
    await bridge.closeQuickCapture();
    await bridge.navigate("/studio");
    expect(invoked).toContain("xguru:navigate");

    const malformed = createDesktopPreloadBridge(() => Promise.resolve("unexpected"), "darwin");
    expect((await malformed.submitQuickCapture({ target: "tomorrow_line", line: "x" })).ok).toBe(
      false,
    );
    expect((await malformed.getQuickCaptureContext()).dailyReplyCount).toBe(0);
    expect((await malformed.getSafeSecretsStatus()).available).toBe(false);
  });
});

function createFakeSmokeController(): DesktopController {
  return {
    start: vi.fn<DesktopController["start"]>(),
    navigate: vi.fn<DesktopController["navigate"]>(() => Promise.resolve()),
    focusMainWindow: vi.fn<DesktopController["focusMainWindow"]>(),
    toggleQuickCapture: vi.fn<DesktopController["toggleQuickCapture"]>(() => Promise.resolve()),
    verifyQuickCapturePreload: vi.fn<DesktopController["verifyQuickCapturePreload"]>(() =>
      Promise.resolve(true),
    ),
    closeQuickCapture: vi.fn<DesktopController["closeQuickCapture"]>(),
    startSprintBlock: vi.fn<DesktopController["startSprintBlock"]>(),
    stopSprintBlock: vi.fn<DesktopController["stopSprintBlock"]>(),
    tick: vi.fn<DesktopController["tick"]>(),
    getHudTitle: () => "0/80",
    getLiveState: () => null,
    getQuickCaptureContext: () => ({
      tomorrowLinesCount: 1,
      dailyReplyCount: 0,
      xApiEnabled: false,
      activeAuditionCount: 0,
    }),
    submitQuickCapture: vi.fn<DesktopController["submitQuickCapture"]>(() =>
      Promise.resolve({ ok: true, target: "tomorrow_line", message: "Saved" }),
    ),
    getSafeSecretsStatus: () =>
      Promise.resolve({ available: true, filePath: "/tmp/s", keyNames: [] }),
    stop: vi.fn<DesktopController["stop"]>(() => Promise.resolve()),
  };
}

describe("Electron smoke runner", () => {
  it("writes a JSON smoke report and gates report.ok on darwin shortcut registration", async () => {
    const tempDir = mkdtempSync(join(tmpdir(), "xguru-smoke-unit-"));
    const reportPath = join(tempDir, "smoke.json");
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response("ok", { status: 200 })),
    );
    vi.stubEnv("XGURU_DESKTOP_SMOKE_REPORT", reportPath);
    try {
      const exitApp = vi.fn<(code: number) => void>();
      const fakeController = createFakeSmokeController();
      const report = await runSmokeVerification(
        fakeController,
        { serverUrl: "http://127.0.0.1:4444", port: 4444, shortcutRegistered: true },
        exitApp,
        "darwin",
      );
      expect(report.ok).toBe(true);
      expect(report.quickCapturePreloadVerified).toBe(true);
      expect(exitApp).toHaveBeenCalledWith(0);
      expect(readFileSync(reportPath, "utf8")).toContain('"hudTitle": "0/80"');

      const failedShortcutExit = vi.fn<(code: number) => void>();
      const failedReport = await runSmokeVerification(
        fakeController,
        { serverUrl: "http://127.0.0.1:4444", port: 4444, shortcutRegistered: false },
        failedShortcutExit,
        "darwin",
      );
      expect(failedReport.ok).toBe(false);
      expect(failedShortcutExit).toHaveBeenCalledWith(1);
    } finally {
      globalThis.fetch = originalFetch;
      vi.unstubAllEnvs();
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
