import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: {
      index: "src/index.ts",
    },
    format: ["esm"],
    dts: false,
    clean: false,
    sourcemap: true,
    platform: "node",
    external: ["electron", "better-sqlite3"],
  },
  {
    entry: {
      main: "src/main.ts",
    },
    format: ["esm"],
    dts: false,
    clean: false,
    sourcemap: true,
    platform: "node",
    noExternal: ["@x-guru/core", "@x-guru/server", "hono", "@hono/node-server", "drizzle-orm"],
    external: ["electron", "better-sqlite3"],
  },
  {
    entry: {
      preload: "src/preload.ts",
    },
    format: ["cjs"],
    dts: false,
    clean: false,
    sourcemap: true,
    platform: "node",
    outExtension: () => ({ js: ".cjs" }),
    external: ["electron"],
  },
]);
