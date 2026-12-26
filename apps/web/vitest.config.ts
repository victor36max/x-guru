import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { COVERAGE_EXCLUDE, createPackageVitestConfig } from "../../vitest.shared.mjs";

export default defineConfig(
  createPackageVitestConfig({
    plugins: [react()],
    test: {
      environment: "happy-dom",
      setupFiles: ["./src/test/setup.ts"],
      coverage: {
        exclude: [...COVERAGE_EXCLUDE, "src/test/**"],
      },
    },
  }),
);
