import { act, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mountApp } from "./main";

describe("@x-guru/web bootstrap", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("throws when the #root mount element is missing", () => {
    expect(() => mountApp(null)).toThrow("Root element #root not found");
  });

  it("mounts the X-Guru index route into a DOM container", async () => {
    const container = document.createElement("div");
    container.id = "root";
    document.body.append(container);

    const root = mountApp(container);
    try {
      await waitFor(() => {
        expect(container.querySelector("h1")?.textContent).toBe("X-Guru");
      });
      expect(container.textContent).toContain(
        "Local-first X writing and audience-growth operating system.",
      );
    } finally {
      act(() => {
        root.unmount();
      });
    }
  });
});
