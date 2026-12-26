import { rmSync } from "node:fs";

export default function globalTeardown(): void {
  const owned = process.env["XGURU_E2E_DATA_DIR_OWNED"];
  const dataDir = process.env["XGURU_E2E_DATA_DIR"];
  if (owned === "1" && dataDir !== undefined && dataDir !== "") {
    rmSync(dataDir, { recursive: true, force: true });
  }
}
