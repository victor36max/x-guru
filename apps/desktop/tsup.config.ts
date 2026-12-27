import { defineConfig } from "tsup";

const DESKTOP_EXTERNAL = [
  "electron",
  "better-sqlite3",
  "@resvg/resvg-js",
  /^@earendil-works\/pi-/u,
];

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
    external: DESKTOP_EXTERNAL,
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
    banner: {
      js: 'import { createRequire as __xguruCreateRequire } from "node:module"; const require = __xguruCreateRequire(import.meta.url);',
    },
    noExternal: [
      "@x-guru/core",
      "@x-guru/charts",
      "@x-guru/server",
      "@x-guru/server/ai",
      "@x-guru/server/server",
      "hono",
      "@hono/node-server",
      "drizzle-orm",
    ],
    external: DESKTOP_EXTERNAL,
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
