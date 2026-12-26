import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    node: "src/node.ts",
    "rules/analytics/index": "src/rules/analytics/index.ts",
    "rules/writing/index": "src/rules/writing/index.ts",
  },
  format: ["esm"],
  dts: false,
  clean: true,
  sourcemap: true,
  external: ["better-sqlite3"],
});
