import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/app.ts", "src/server.ts", "src/ai/index.ts"],
  format: ["esm"],
  dts: false,
  clean: true,
  sourcemap: true,
  platform: "node",
});
