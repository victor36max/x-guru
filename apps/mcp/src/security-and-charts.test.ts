import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { startHttpMcpServer } from "./index.js";
import {
  FIXED_NOW,
  cleanupTempDir,
  createLinkedMcpClient,
  createTempDir,
  getNestedId,
} from "./test-helpers.js";
import { toVisualAssetSpec } from "./tools/chart-asset.js";
import { parseMcpChartSpec, resolveConfinedChartOutPath } from "./tools/chart-spec.js";

const cleanups: (() => void)[] = [];

function makeDir(prefix = "xguru-mcp-sec-"): string {
  const dir = createTempDir(prefix);
  cleanups.push(() => {
    cleanupTempDir(dir);
  });
  return dir;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

function rawPostMcp(
  port: number,
  headers: Record<string, string>,
): Promise<{ status: number; body: string }> {
  return new Promise((resolveReq, rejectReq) => {
    const req = httpRequest(
      {
        hostname: "127.0.0.1",
        port,
        path: "/mcp",
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          body += chunk;
        });
        res.on("end", () => {
          resolveReq({ status: res.statusCode ?? 0, body });
        });
      },
    );
    req.on("error", rejectReq);
    req.end(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }));
  });
}

const ALL_FIVE_MCP_SPECS = [
  {
    kind: "quadrant",
    title: "Developer Databases",
    subtitle: "Mobile Grid",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    xAxis: { leftLabel: "Slow", rightLabel: "Fast" },
    yAxis: { topLabel: "Simple", bottomLabel: "Complex" },
    points: [{ id: "sqlite", label: "SQLite WAL", x: 80, y: 85, debatable: true }],
  },
  {
    kind: "unfair_ranking",
    title: "Local Stacks",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    items: [{ rank: 1, label: "SQLite WAL", score: 95, debatable: true }],
  },
  {
    kind: "before_after",
    title: "Build Speed",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    theme: "porcelain",
    before: { label: "Before", date: "Jan 2025", headline: "40m", points: ["Slow"] },
    after: { label: "After", date: "Dec 2026", headline: "2m", points: ["Fast"] },
    deltaBadge: "-95%",
  },
  {
    kind: "price_breakdown",
    title: "Solo Costs",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    totalLabel: "Total",
    totalValue: "$25",
    items: [{ label: "VPS", amount: 25, formattedValue: "$25", highlight: true }],
  },
  {
    kind: "table",
    title: "Modes",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    columns: [{ label: "Mode" }, { label: "Calls" }],
    rows: [{ cells: ["Offline", "0"], highlight: true }],
  },
] as const;

describe("@x-guru/mcp HTTP Host & Origin security on /mcp", () => {
  it("rejects spoofed Host and cross-origin Origin headers with 403 while allowing same-origin", async () => {
    const dir = makeDir();
    const httpMcp = await startHttpMcpServer({ dataDir: dir, port: 0, now: FIXED_NOW });
    const loopbackHost = `127.0.0.1:${String(httpMcp.port)}`;
    try {
      const results = await Promise.all([
        rawPostMcp(httpMcp.port, { host: "evil.example.com" }),
        rawPostMcp(httpMcp.port, { host: "evil@127.0.0.1" }),
        rawPostMcp(httpMcp.port, { host: loopbackHost, origin: "https://evil.example.com" }),
        rawPostMcp(httpMcp.port, { host: loopbackHost, origin: "http://127.0.0.1:9999" }),
        rawPostMcp(httpMcp.port, { host: loopbackHost, origin: "not-a-valid-url" }),
        rawPostMcp(httpMcp.port, { host: loopbackHost, origin: `http://${loopbackHost}` }),
      ]);
      for (const blocked of results.slice(0, 5)) {
        expect(blocked.status).toBe(403);
      }
      expect(results[5]?.status).not.toBe(403);
    } finally {
      await httpMcp.close();
    }
  });
});

describe("@x-guru/mcp chart confinement", () => {
  it("confines outPath inside XGURU_DATA_DIR and blocks traversal and symlink escapes", async () => {
    const dir = makeDir();
    const outsideDir = makeDir("xguru-mcp-outside-");
    const symlinkSubdir = join(dir, "linked-outside");
    symlinkSync(outsideDir, symlinkSubdir);
    const outsideFile = join(outsideDir, "target.png");
    writeFileSync(outsideFile, "x", "utf8");
    const symlinkFile = join(dir, "linked-file.png");
    symlinkSync(outsideFile, symlinkFile);

    expect(() => resolveConfinedChartOutPath(dir, "   ")).toThrow(/empty/u);
    expect(() => resolveConfinedChartOutPath(dir, ".")).toThrow(/XGURU_DATA_DIR/u);
    expect(() => resolveConfinedChartOutPath(dir, "../escape.png")).toThrow(/XGURU_DATA_DIR/u);
    expect(() => resolveConfinedChartOutPath(dir, join(outsideDir, "a.png"))).toThrow(
      /XGURU_DATA_DIR/u,
    );
    expect(() => resolveConfinedChartOutPath(dir, join(symlinkSubdir, "sub", "x.png"))).toThrow(
      /symlink/u,
    );
    expect(() => resolveConfinedChartOutPath(dir, symlinkFile)).toThrow(/symbolic link/u);

    const harness = await createLinkedMcpClient(dir);
    try {
      const escaped = await harness.callTool("xguru_chart_render", {
        spec: ALL_FIVE_MCP_SPECS[1],
        outPath: "../outside-escape.png",
      });
      expect(escaped.isError).toBe(true);

      const safeRel = await harness.callTool("xguru_chart_render", {
        spec: ALL_FIVE_MCP_SPECS[0],
        outPath: "charts/safe-quadrant.png",
        saveAsset: true,
      });
      expect(safeRel.isError).toBe(false);
      expect(existsSync(join(dir, "charts", "safe-quadrant.png"))).toBe(true);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp ChartSpec validation & persistence", () => {
  it("validates full per-kind ChartSpec and persists template items for all 5 kinds", async () => {
    const dir = makeDir();
    mkdirSync(join(dir, "charts"), { recursive: true });
    const harness = await createLinkedMcpClient(dir);
    try {
      const results = await Promise.all(
        ALL_FIVE_MCP_SPECS.map((spec) =>
          harness.callTool("xguru_chart_render", { spec, saveAsset: true }),
        ),
      );
      for (const [idx, res] of results.entries()) {
        const expectedSpec = toVisualAssetSpec(parseMcpChartSpec(ALL_FIVE_MCP_SPECS[idx]));
        expect(res.isError).toBe(false);
        expect(expectedSpec.items.length).toBeGreaterThan(0);
        expect(res.data["savedAsset"]).toMatchObject({ specJson: expectedSpec });
      }
      const partial = await harness.callTool("xguru_chart_render", {
        spec: { kind: "quadrant", title: "Partial", watermarkHandle: "@a" },
      });
      expect(partial.isError).toBe(true);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp shadowban Step 6 & post V2/series lineage", () => {
  it("evaluates Step 6 non-follower drop and persists parentPostId/series fields", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const audit = await harness.callTool("xguru_health_audit", {
        baselineNonFollowerImpressions: 1000,
        currentNonFollowerImpressions: 200,
        baselineFollowerImpressions: 200,
        currentFollowerImpressions: 180,
        save: true,
      });
      expect(audit.data["shadowbanReport"]).toMatchObject({
        status: "suspected",
        nonFollowerDropDetected: true,
        failedSteps: ["analytics_split"],
      });
      expect(audit.data["saved"]).toMatchObject({
        shadowbanStepsJson: { nonFollowerImpressionsHealthy: false },
      });

      const v1Id = getNestedId(
        (await harness.callTool("xguru_post_workflow", { action: "create_scratch", body: "V1" }))
          .data,
        "post",
      );
      const v2 = await harness.callTool("xguru_post_workflow", {
        action: "create_scratch",
        kind: "v2",
        shape: "quadrant_chart",
        body: "Read every comment. Added the 4 missing tools.",
        parentPostId: v1Id,
        seriesName: "Chart Series",
        seriesPart: 1,
      });
      expect(v2.data["post"]).toMatchObject({
        kind: "v2",
        parentPostId: v1Id,
        seriesName: "Chart Series",
        seriesPart: 1,
      });
    } finally {
      await harness.close();
    }
  });
});
