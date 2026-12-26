import { describe, expect, it } from "vitest";
import { CLI_NAME, formatCliBanner } from "./index.js";

describe("@x-guru/cli", () => {
  it("formats the CLI banner with app name and version", () => {
    expect(CLI_NAME).toBe("xguru");
    expect(formatCliBanner()).toBe("xguru (X-Guru v0.0.1)");
  });
});
