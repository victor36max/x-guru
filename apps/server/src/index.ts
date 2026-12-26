import { pathToFileURL } from "node:url";
import { resolveServerConfig, startServer } from "./server.js";

export {
  type ServerConfig,
  type StartedServer,
  firstNonEmpty,
  parsePort,
  resolveServerConfig,
  startServer,
} from "./server.js";

function isDirectEntrypoint(): boolean {
  const entry = process.argv[1];
  if (entry === undefined || entry === "") {
    return false;
  }
  return import.meta.url === pathToFileURL(entry).href;
}

/* v8 ignore start -- CLI boot wiring is exercised in E2E and live server runs */
if (isDirectEntrypoint()) {
  const started = await startServer(resolveServerConfig(), (info) => {
    console.log(`X-Guru server listening on http://${info.address}:${String(info.port)}`);
  });

  const shutdown = () => {
    void started.close();
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
/* v8 ignore stop */
