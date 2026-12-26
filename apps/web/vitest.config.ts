import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { createPackageVitestConfig } from "../../vitest.shared.mjs";

export default defineConfig(
  createPackageVitestConfig({
    plugins: [react()],
    test: {
      environment: "happy-dom",
    },
  }),
);
