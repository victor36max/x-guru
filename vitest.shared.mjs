export const COVERAGE_THRESHOLDS = {
  lines: 80.01,
  statements: 80.01,
  functions: 80.01,
  branches: 80.01,
};

export const COVERAGE_EXCLUDE = [
  "src/**/*.test.{ts,tsx}",
  "src/**/*.spec.{ts,tsx}",
  "src/routeTree.gen.ts",
  "src/db/migrations/**",
  "**/*.sql",
  "**/*.d.ts",
  "**/tsup.config.*",
  "**/vite.config.*",
  "**/vitest.config.*",
  "**/playwright.config.*",
];

/**
 * @param {import("vitest/config").ViteUserConfig} [overrides]
 * @returns {import("vitest/config").ViteUserConfig}
 */
export function createPackageVitestConfig(overrides = {}) {
  const testOverrides = overrides.test;
  const coverageOverrides = testOverrides?.coverage;

  return {
    ...overrides,
    test: {
      globals: false,
      environment: "node",
      include: ["src/**/*.{test,spec}.{ts,tsx}"],
      ...testOverrides,
      coverage: {
        provider: "v8",
        reporter: ["text", "json-summary", "html"],
        include: ["src/**/*.{ts,tsx}"],
        exclude: COVERAGE_EXCLUDE,
        thresholds: COVERAGE_THRESHOLDS,
        ...coverageOverrides,
      },
    },
  };
}
