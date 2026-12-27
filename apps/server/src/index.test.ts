import { describe, expect, it } from "vitest";
import { firstNonEmpty, parsePort, resolveServerConfig, startServer } from "./index.js";

describe("@x-guru/server config and lifecycle", () => {
  it("selects the first non-empty trimmed value", () => {
    expect(firstNonEmpty(undefined, "  ", " 4000 ", "5000")).toBe("4000");
    expect(firstNonEmpty(undefined, "")).toBeUndefined();
  });

  it("parses valid ports and rejects invalid values", () => {
    expect(parsePort(undefined, 3001)).toBe(3001);
    expect(parsePort("0", 3001)).toBe(0);
    expect(parsePort("8080", 3001)).toBe(8080);
    expect(() => parsePort("abc", 3001)).toThrow("Invalid server port: abc");
    expect(() => parsePort("70000", 3001)).toThrow("Invalid server port: 70000");
  });

  it("resolves server config preferring XGURU_SERVER_PORT over PORT", () => {
    expect(resolveServerConfig({})).toStrictEqual({ hostname: "127.0.0.1", port: 3001 });
    expect(
      resolveServerConfig({ HOST: "0.0.0.0", PORT: "4100", XGURU_SERVER_PORT: "4200" }),
    ).toStrictEqual({
      hostname: "0.0.0.0",
      port: 4200,
    });
  });

  it("forwards XGURU_WEB_DIST_DIR and XGURU_MIGRATIONS_DIR when provided", () => {
    expect(
      resolveServerConfig({
        XGURU_WEB_DIST_DIR: " /tmp/web-dist ",
        XGURU_MIGRATIONS_DIR: " /tmp/migrations ",
      }),
    ).toStrictEqual({
      hostname: "127.0.0.1",
      port: 3001,
      contextOptions: {
        webDistDir: "/tmp/web-dist",
        migrationsFolder: "/tmp/migrations",
      },
    });
  });
});

describe("@x-guru/server lifecycle", () => {
  it("starts on an ephemeral port and responds to /health", async () => {
    let listeningPort = -1;
    const started = await startServer({ hostname: "127.0.0.1", port: 0 }, (info) => {
      listeningPort = info.port;
    });
    try {
      expect(started.port).toBeGreaterThan(0);
      expect(listeningPort).toBe(started.port);
      const response = await fetch(`http://127.0.0.1:${String(started.port)}/health`);
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({ status: "ok", app: "X-Guru" });
    } finally {
      await started.close();
    }
  });
});
