import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { createPackageVitestConfig } from "../../vitest.shared.mjs";

export default defineConfig(
  createPackageVitestConfig({
    plugins: [react()],
    test: {
      environment: "happy-dom",
      setupFiles: ["./src/test/setup.ts"],
      coverage: {
        exclude: [
          "src/**/*.test.{ts,tsx}",
          "src/**/*.spec.{ts,tsx}",
          "src/test/**",
          "src/routeTree.gen.ts",
          "src/db/migrations/**",
          "**/*.sql",
          "**/*.d.ts",
          "**/tsup.config.*",
          "**/vite.config.*",
          "**/vitest.config.*",
          "**/playwright.config.*",
        ],
      },
    },
  }),
);
