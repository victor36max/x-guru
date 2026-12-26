import { serve } from "@hono/node-server";
import { createApp } from "./app.js";

const app = createApp();
const hostname = process.env["HOST"] ?? "127.0.0.1";
const rawPort = process.env["PORT"] ?? process.env["XGURU_SERVER_PORT"] ?? "3001";
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error(`Invalid server port: ${rawPort}`);
}

const server = serve(
  {
    fetch: app.fetch,
    hostname,
    port,
  },
  (info) => {
    console.log(`X-Guru server listening on http://${info.address}:${String(info.port)}`);
  },
);

const shutdown = () => {
  server.close();
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
