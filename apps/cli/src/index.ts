import { APP_NAME, APP_VERSION } from "@x-guru/core";

export const CLI_NAME = "xguru";

export function formatCliBanner(): string {
  return `${CLI_NAME} (${APP_NAME} v${APP_VERSION})`;
}
