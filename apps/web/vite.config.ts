import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function firstNonEmpty(...values: ReadonlyArray<string | undefined>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed !== undefined && trimmed !== "") {
      return trimmed;
    }
  }
  return undefined;
}

function parsePort(rawValue: string | undefined, fallback: number, min = 0): number {
  const trimmed = rawValue?.trim();
  if (trimmed === undefined || trimmed === "" || !/^\d+$/u.test(trimmed)) {
    return fallback;
  }
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= min && parsed <= 65535 ? parsed : fallback;
}

const webPort = parsePort(process.env["WEB_PORT"], 5173, 0);
const serverPort = parsePort(
  firstNonEmpty(process.env["XGURU_SERVER_PORT"], process.env["PORT"]),
  3001,
  1,
);
const serverUrl =
  firstNonEmpty(process.env["XGURU_SERVER_URL"]) ?? `http://127.0.0.1:${String(serverPort)}`;

export default defineConfig({
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
  ],
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: false,
    proxy: {
      "/health": {
        target: serverUrl,
        changeOrigin: true,
      },
      "/api": {
        target: serverUrl,
        changeOrigin: true,
      },
    },
  },
});
