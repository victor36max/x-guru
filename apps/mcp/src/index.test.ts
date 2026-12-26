import { describe, expect, it } from "vitest";
import { getMcpServerMetadata, MCP_SERVER_NAME } from "./index.js";

describe("@x-guru/mcp", () => {
  it("returns MCP server metadata", () => {
    expect(MCP_SERVER_NAME).toBe("xguru-mcp");
    expect(getMcpServerMetadata()).toStrictEqual({
      name: "xguru-mcp",
      app: "X-Guru",
      version: "0.0.1",
    });
  });
});
