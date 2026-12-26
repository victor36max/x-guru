import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { getStaticContentType, resolveStaticAssetPath } from "./static-web.js";

const tempDirs: string[] = [];

function createFixtureDist(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-web-dist-"));
  tempDirs.push(dir);
  mkdirSync(join(dir, "assets"), { recursive: true });
  writeFileSync(join(dir, "index.html"), "<!doctype html><div id='root'>X-Guru</div>", "utf8");
  writeFileSync(join(dir, "assets", "app.js"), "console.log('xguru');", "utf8");
  writeFileSync(join(dir, "assets", "style.css"), "body{color:#fff}", "utf8");
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("@x-guru/server static web hosting — paths & MIME", () => {
  it("maps file extensions to safe content types", () => {
    expect(getStaticContentType("/index.html")).toBe("text/html; charset=utf-8");
    expect(getStaticContentType("/assets/app.js")).toBe("application/javascript; charset=utf-8");
    expect(getStaticContentType("/assets/style.css")).toBe("text/css; charset=utf-8");
    expect(getStaticContentType("/icon.svg")).toBe("image/svg+xml");
    expect(getStaticContentType("/file.unknown")).toBe("application/octet-stream");
  });

  it("rejects path traversal, malformed URIs, null bytes, and API paths", () => {
    const distDir = createFixtureDist();
    expect(resolveStaticAssetPath(distDir, "/api")).toBeNull();
    expect(resolveStaticAssetPath(distDir, "/api/today")).toBeNull();
    expect(resolveStaticAssetPath(distDir, "/health")).toBeNull();
    expect(resolveStaticAssetPath(distDir, "/%E0%A4%A")).toBeNull();
    expect(resolveStaticAssetPath(distDir, "/index%00.html")).toBeNull();
    expect(resolveStaticAssetPath(distDir, "/../package.json")).toBeNull();
    expect(resolveStaticAssetPath(distDir, "/assets/missing.js")).toBeNull();

    // Symlink escaping webDistDir must be rejected
    const outsideDir = mkdtempSync(join(tmpdir(), "xguru-outside-"));
    tempDirs.push(outsideDir);
    const outsideFile = join(outsideDir, "secret.txt");
    writeFileSync(outsideFile, "secret", "utf8");
    symlinkSync(outsideFile, join(distDir, "assets", "escape.txt"));
    expect(resolveStaticAssetPath(distDir, "/assets/escape.txt")).toBeNull();
  });
});

describe("@x-guru/server static web hosting — HTTP serving", () => {
  it("serves static assets and SPA fallback for all 5 workspaces while preserving /health and /api 404s", async () => {
    const distDir = createFixtureDist();
    const dataDir = mkdtempSync(join(tmpdir(), "xguru-static-data-"));
    tempDirs.push(dataDir);
    const app = createApp({ dataDir, webDistDir: distDir });

    const rootRes = await app.request("/");
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(rootRes.headers.get("Cache-Control")).toBe("no-cache");
    expect(await rootRes.text()).toContain("X-Guru");

    const routes = ["/studio", "/radar", "/vault", "/lab", "/settings", "/calibration"];
    const spaResponses = await Promise.all(
      routes.map((route) => Promise.resolve(app.request(route))),
    );
    for (const spaRes of spaResponses) {
      expect(spaRes.status).toBe(200);
      expect(spaRes.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    }

    const assetRes = await app.request("/assets/app.js");
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    // Extensionless /assets/* SPA fallback must NOT receive immutable caching
    const assetFallbackRes = await app.request("/assets/spa-route");
    expect(assetFallbackRes.status).toBe(200);
    expect(assetFallbackRes.headers.get("Cache-Control")).toBe("no-cache");
    expect((await app.request("/assets/does-not-exist.js")).status).toBe(404);
    expect((await app.request("/health")).status).toBe(200);
    expect((await app.request("/api/does-not-exist")).status).toBe(404);
  });

  it("gracefully skips static mounting when webDistDir does not exist", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "xguru-missing-web-"));
    tempDirs.push(dataDir);
    const app = createApp({ dataDir, webDistDir: join(dataDir, "nonexistent") });
    const res = await app.request("/studio");
    expect(res.status).toBe(404);
  });
});
