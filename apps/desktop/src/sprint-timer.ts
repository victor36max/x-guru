import type { ActiveSprintTimerState } from "./types.js";

export const DEFAULT_SPRINT_BLOCK_DURATION_MS = 20 * 60 * 1000;

export interface SprintTimerOptions {
  readonly blockDurationMs?: number;
  readonly now?: () => number;
  readonly onBlockComplete?: (event: {
    readonly blockNumber: 1 | 2 | 3;
    readonly completedBlocks: readonly (1 | 2 | 3)[];
    readonly allSixtyMinutesDone: boolean;
  }) => void;
}

export interface SprintTimerController {
  startBlock(blockNumber: 1 | 2 | 3): ActiveSprintTimerState;
  stop(): ActiveSprintTimerState;
  tick(nowMs?: number): ActiveSprintTimerState;
  getState(nowMs?: number): ActiveSprintTimerState;
  syncCompletedBlocks(blocks: readonly (1 | 2 | 3)[], sprintDate?: string): ActiveSprintTimerState;
}

interface InternalTimerState {
  active: boolean;
  blockNumber: 1 | 2 | 3;
  endsAtMs: number | null;
  sprintDate: string | null;
  readonly completed: Set<1 | 2 | 3>;
}

function snapshotTimer(state: InternalTimerState, nowMs: number): ActiveSprintTimerState {
  const remainingMs =
    state.active && state.endsAtMs !== null ? Math.max(0, state.endsAtMs - nowMs) : 0;
  return {
    active: state.active,
    blockNumber: state.blockNumber,
    endsAtMs: state.endsAtMs,
    remainingMs,
    completedBlocks: [...state.completed].toSorted((a, b) => a - b),
  };
}

function advanceTimer(
  state: InternalTimerState,
  nowMs: number,
  onBlockComplete: SprintTimerOptions["onBlockComplete"],
): ActiveSprintTimerState {
  if (state.active && state.endsAtMs !== null && nowMs >= state.endsAtMs) {
    const finishedBlock = state.blockNumber;
    state.active = false;
    state.endsAtMs = null;
    state.completed.add(finishedBlock);
    const completedBlocks = [...state.completed].toSorted((a, b) => a - b);
    onBlockComplete?.({
      blockNumber: finishedBlock,
      completedBlocks,
      allSixtyMinutesDone: completedBlocks.length === 3,
    });
  }
  return snapshotTimer(state, nowMs);
}

/**
 * Local 20/20/20 sprint timer state machine (Ch 19: three 20-minute blocks around a builder's day).
 */
export function createSprintTimer(options: SprintTimerOptions = {}): SprintTimerController {
  const blockDurationMs = options.blockDurationMs ?? DEFAULT_SPRINT_BLOCK_DURATION_MS;
  const nowFn = options.now ?? (() => Date.now());
  const state: InternalTimerState = {
    active: false,
    blockNumber: 1,
    endsAtMs: null,
    sprintDate: null,
    completed: new Set<1 | 2 | 3>(),
  };

  return {
    startBlock(nextBlock) {
      const nowMs = nowFn();
      state.active = true;
      state.blockNumber = nextBlock;
      state.endsAtMs = nowMs + blockDurationMs;
      return snapshotTimer(state, nowMs);
    },
    stop() {
      state.active = false;
      state.endsAtMs = null;
      return snapshotTimer(state, nowFn());
    },
    tick(explicitNowMs) {
      return advanceTimer(state, explicitNowMs ?? nowFn(), options.onBlockComplete);
    },
    getState(explicitNowMs) {
      return snapshotTimer(state, explicitNowMs ?? nowFn());
    },
    syncCompletedBlocks(blocks, sprintDate) {
      if (sprintDate !== undefined) {
        state.sprintDate = sprintDate;
      }
      state.completed.clear();
      for (const item of blocks) {
        state.completed.add(item);
      }
      return snapshotTimer(state, nowFn());
    },
  };
}
