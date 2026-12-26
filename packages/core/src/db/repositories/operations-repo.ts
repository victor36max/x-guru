import type { XguruDb } from "../migrate.js";
import { createExperimentsRepository, type StartExperimentInput } from "./experiments-repo.js";
import {
  createHealthLedgerRepository,
  type CreateHealthAuditInput,
  type LogOffPlatformConversionInput,
  type RecordXApiCallInput,
} from "./health-ledger-repo.js";
import {
  createSprintsQuestRepository,
  type UpdateDailySprintInput,
  type UpdateQuestDayInput,
} from "./sprints-quest-repo.js";

export function createOperationsRepository(db: XguruDb) {
  return {
    ...createSprintsQuestRepository(db),
    ...createExperimentsRepository(db),
    ...createHealthLedgerRepository(db),
  };
}

export type {
  CreateHealthAuditInput,
  LogOffPlatformConversionInput,
  RecordXApiCallInput,
  StartExperimentInput,
  UpdateDailySprintInput,
  UpdateQuestDayInput,
};
