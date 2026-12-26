import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const rawPort = process.env["WEB_PORT"] ?? process.env["PORT"] ?? "5173";
const parsedPort = Number(rawPort);
const webPort = Number.isInteger(parsedPort) && parsedPort >= 0 ? parsedPort : 5173;
const serverUrl = process.env["XGURU_SERVER_URL"] ?? "http://127.0.0.1:3001";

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
