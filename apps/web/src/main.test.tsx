import { act, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountApp } from "./main";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeTodayResponse,
  makeXApiStatus,
} from "./test/test-helpers";

function resolveBootstrapResponse(input: RequestInfo | URL): Promise<Response> {
  const url = extractUrl(input);
  if (url.includes("/api/profile")) {
    return Promise.resolve(jsonResponse(makeProfileResponse()));
  }
  if (url.includes("/api/xapi/status")) {
    return Promise.resolve(jsonResponse(makeXApiStatus()));
  }
  if (url.includes("/api/events/snapshot")) {
    return Promise.resolve(jsonResponse(makeLiveSnapshot()));
  }
  return Promise.resolve(jsonResponse(makeTodayResponse()));
}

describe("@x-guru/web bootstrap", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  it("throws when the #root mount element is missing", () => {
    expect(() => mountApp(null)).toThrow("Root element #root not found");
  });

  it("mounts the X-Guru Midnight Transit Operate shell into a DOM container", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(resolveBootstrapResponse);

    const container = document.createElement("div");
    container.id = "root";
    document.body.append(container);

    const root = mountApp(container);
    try {
      await waitFor(() => {
        expect(container.querySelector("h1")?.textContent).toBe("Today");
      });
      expect(container.textContent).toContain("X-Guru");
      expect(container.textContent).toContain("X API OFF · Local Mode");
    } finally {
      act(() => {
        root.unmount();
      });
    }
  });
});
