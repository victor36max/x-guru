import { eq } from "drizzle-orm";
import type { XguruDb } from "../migrate.js";
import { audienceCrm } from "../schema.js";
import { addHoursIso, nowIso } from "./utils.js";

export function getMutualCircleStatsRow(db: XguruDb, asOfIso: string = nowIso()) {
  const mutuals = db.select().from(audienceCrm).where(eq(audienceCrm.isMutual, true)).all();
  const weekCutoff = addHoursIso(asOfIso, -168);
  const activeWeeklyMutuals = mutuals.filter(
    (c) => c.lastInteractionAt !== null && c.lastInteractionAt >= weekCutoff,
  ).length;
  return { mutualCount: mutuals.length, activeWeeklyMutuals };
}
