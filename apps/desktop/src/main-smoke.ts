import { writeFileSync } from "node:fs";
import type { DesktopController } from "./desktop-controller.js";
import type { DesktopWorkspaceRoute } from "./types.js";

export interface SmokeReport {
  readonly ok: boolean;
  readonly platform: NodeJS.Platform;
  readonly arch: string;
  readonly electronVersion: string | undefined;
  readonly port: number;
  readonly shortcutRegistered: boolean;
  readonly hudTitle: string;
  readonly routeStatuses: Readonly<Record<string, number>>;
  readonly tomorrowResult: Awaited<ReturnType<DesktopController["submitQuickCapture"]>>;
  readonly storyResult: Awaited<ReturnType<DesktopController["submitQuickCapture"]>>;
  readonly safeSecretsAvailable: boolean;
}

const SMOKE_ROUTES: readonly DesktopWorkspaceRoute[] = ["/", "/studio", "/radar", "/vault", "/lab"];

async function navigateSequentially(
  controller: DesktopController,
  routes: readonly DesktopWorkspaceRoute[],
  index = 0,
): Promise<void> {
  const route = routes[index];
  if (route === undefined) {
    return;
  }
  await controller.navigate(route);
  await navigateSequentially(controller, routes, index + 1);
}

async function verifyWorkspaceRoutes(
  controller: DesktopController,
  serverUrl: string,
): Promise<Record<string, number>> {
  const responses = await Promise.all(
    SMOKE_ROUTES.map(async (route) => {
      const res = await fetch(`${serverUrl}${route}`);
      return [route, res.status] as const;
    }),
  );
  await navigateSequentially(controller, SMOKE_ROUTES);
  return Object.fromEntries(responses);
}

async function runQuickCaptureSmoke(controller: DesktopController) {
  await controller.toggleQuickCapture();
  const tomorrowResult = await controller.submitQuickCapture({
    target: "tomorrow_line",
    line: "Smoke test concrete line for tomorrow",
  });
  const storyResult = await controller.submitQuickCapture({
    target: "story_bank",
    title: "Electron 45 smoke test story",
    rawNote: "Verified live SQLite WAL inside Electron 45 on macOS arm64.",
    sharpDetail: "Zero ABI rebuilds with better-sqlite3 N-API prebuild",
    onlyIKnowFact: "Passed 5 workspaces + HUD + hotkey in one smoke run",
  });
  controller.closeQuickCapture();
  return { tomorrowResult, storyResult };
}

function writeSmokeReport(report: SmokeReport): void {
  const reportPath = process.env["XGURU_DESKTOP_SMOKE_REPORT"];
  if (reportPath !== undefined && reportPath.length > 0) {
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    return;
  }
  console.log(JSON.stringify(report, null, 2));
}

export async function runSmokeVerification(
  controller: DesktopController,
  started: {
    readonly serverUrl: string;
    readonly port: number;
    readonly shortcutRegistered: boolean;
  },
  exitApp: (code: number) => void,
): Promise<SmokeReport> {
  const [routeStatuses, healthRes] = await Promise.all([
    verifyWorkspaceRoutes(controller, started.serverUrl),
    fetch(`${started.serverUrl}/health`),
  ]);
  const { tomorrowResult, storyResult } = await runQuickCaptureSmoke(controller);
  const hudTitle = controller.getHudTitle();
  const safeSecrets = await controller.getSafeSecretsStatus();

  const report: SmokeReport = {
    ok:
      healthRes.status === 200 &&
      Object.values(routeStatuses).every((status) => status === 200) &&
      tomorrowResult.ok &&
      storyResult.ok &&
      hudTitle.includes("/80"),
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron,
    port: started.port,
    shortcutRegistered: started.shortcutRegistered,
    hudTitle,
    routeStatuses,
    tomorrowResult,
    storyResult,
    safeSecretsAvailable: safeSecrets.available,
  };

  writeSmokeReport(report);
  await controller.stop();
  exitApp(report.ok ? 0 : 1);
  return report;
}
