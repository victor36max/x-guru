import { cpSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    node: "src/node.ts",
    "db/index": "src/db/index.ts",
    "db/schema": "src/db/schema.ts",
    "rules/analytics/index": "src/rules/analytics/index.ts",
    "rules/writing/index": "src/rules/writing/index.ts",
    "xapi/index": "src/xapi/index.ts",
    "ai/index": "src/ai/index.ts",
    "playbook/index": "src/playbook/index.ts",
  },
  format: ["esm"],
  dts: false,
  clean: true,
  sourcemap: true,
  external: ["better-sqlite3", "drizzle-orm"],
  onSuccess: async () => {
    const srcMigrations = resolve("src/db/migrations");
    const distMigrations = resolve("dist/db/migrations");
    if (existsSync(srcMigrations)) {
      cpSync(srcMigrations, distMigrations, { recursive: true });
    }
    await Promise.resolve();
  },
});
