import type { XguruDb } from "../migrate.js";
import {
  createExperimentsHealthRepository,
  type CreateHealthAuditInput,
  type LogOffPlatformConversionInput,
  type RecordXApiCallInput,
  type StartExperimentInput,
} from "./experiments-health-repo.js";
import {
  createSprintsQuestRepository,
  type UpdateDailySprintInput,
  type UpdateQuestDayInput,
} from "./sprints-quest-repo.js";

export function createOperationsRepository(db: XguruDb) {
  return {
    ...createSprintsQuestRepository(db),
    ...createExperimentsHealthRepository(db),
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
