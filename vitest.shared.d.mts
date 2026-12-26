import type { ViteUserConfig } from "vitest/config";

export declare const COVERAGE_THRESHOLDS: {
  readonly lines: 80.01;
  readonly statements: 80.01;
  readonly functions: 80.01;
  readonly branches: 80.01;
};

export declare const COVERAGE_EXCLUDE: readonly string[];

export declare function createPackageVitestConfig(overrides?: ViteUserConfig): ViteUserConfig;
