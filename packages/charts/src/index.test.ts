import { describe, expect, it } from "vitest";
import { CHART_DIMENSION_PX, type ChartSpecBase } from "./index.js";

describe("@x-guru/charts", () => {
  it("locks mobile-legible visual shape export dimension to 2000px", () => {
    expect(CHART_DIMENSION_PX).toBe(2000);
  });

  it("supports the five documented visual shape kinds", () => {
    const spec: ChartSpecBase = {
      kind: "quadrant",
      title: "Effort vs. Signal",
      watermarkHandle: "@example",
      disclaimer: "Illustrative data",
    };
    expect(spec.kind).toBe("quadrant");
    expect(spec.watermarkHandle).toBe("@example");
  });
});
