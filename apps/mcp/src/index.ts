import { APP_NAME, APP_VERSION } from "@x-guru/core";

export const MCP_SERVER_NAME = "xguru-mcp";

export function getMcpServerMetadata(): { name: string; app: string; version: string } {
  return {
    name: MCP_SERVER_NAME,
    app: APP_NAME,
    version: APP_VERSION,
  };
}
