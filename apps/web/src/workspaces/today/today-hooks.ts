import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CheckedState } from "@ui-sdk/react/checkbox";
import type { DailySprintSlots } from "@x-guru/core";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  type DailySprintDto,
  type TodayResponseDto,
  type UpdateSprintPayload,
  addTomorrowLine,
  patchTodaySprint,
  queryKeys,
} from "../../lib";
import type { DailyLogSaveInput } from "./today-daily-log";

export type SlotFieldKey = keyof Omit<DailySprintSlots, "minutesSpent">;

const EMPTY_SLOTS: DailySprintSlots = {
  readAndSaveDone: false,
  writeTwoPostsDone: false,
  quoteClimbingDone: false,
  answerAndFiveRepliesDone: false,
  dailyLogDone: false,
  tomorrowThreeLinesDone: false,
};

function useSprintMutationCore(setMutationError: (msg: string | null) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: UpdateSprintPayload) => patchTodaySprint(patch),
    onMutate: (patch) => {
      setMutationError(null);
      const previous = queryClient.getQueryData<TodayResponseDto>(queryKeys.today);
      if (previous !== undefined) {
        queryClient.setQueryData<TodayResponseDto>(queryKeys.today, {
          ...previous,
          sprint: {
            ...previous.sprint,
            ...patch,
            slotsJson: patch.slotsJson ?? previous.sprint.slotsJson,
            tomorrowThreeLinesJson:
              patch.tomorrowThreeLinesJson ?? previous.sprint.tomorrowThreeLinesJson,
          },
        });
      }
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous !== undefined) {
        queryClient.setQueryData(queryKeys.today, ctx.previous);
      }
      setMutationError(err instanceof Error ? err.message : "Could not save sprint update.");
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
  });
}

function useToggleField(
  mutate: (patch: UpdateSprintPayload) => void,
  key: "block1Completed" | "block2Completed" | "block3Completed" | "offlineAnchorCompleted",
) {
  return useCallback(
    (c: CheckedState) => {
      mutate({ [key]: c === true });
    },
    [key, mutate],
  );
}

function useSprintBlockCallbacks(
  mutate: (patch: UpdateSprintPayload) => void,
  sprint: DailySprintDto | undefined,
) {
  const onToggleBlock1 = useToggleField(mutate, "block1Completed");
  const onToggleBlock2 = useToggleField(mutate, "block2Completed");
  const onToggleBlock3 = useToggleField(mutate, "block3Completed");
  const onToggleAnchor = useToggleField(mutate, "offlineAnchorCompleted");
  const onToggleSlot = useCallback(
    (slotKey: SlotFieldKey, checked: boolean) => {
      mutate({ slotsJson: { ...(sprint?.slotsJson ?? EMPTY_SLOTS), [slotKey]: checked } });
    },
    [mutate, sprint?.slotsJson],
  );
  const onRemoveTomorrowLine = useCallback(
    (index: number) => {
      if (sprint !== undefined) {
        mutate({
          tomorrowThreeLinesJson: sprint.tomorrowThreeLinesJson.filter((_, idx) => idx !== index),
        });
      }
    },
    [mutate, sprint],
  );
  return {
    onToggleBlock1,
    onToggleBlock2,
    onToggleBlock3,
    onToggleAnchor,
    onToggleSlot,
    onRemoveTomorrowLine,
  };
}

export function useTodaySprintActions(sprint: DailySprintDto | undefined) {
  const [mutationError, setMutationError] = useState<string | null>(null);
  const sprintMutation = useSprintMutationCore(setMutationError);
  const callbacks = useSprintBlockCallbacks(sprintMutation.mutate, sprint);
  const onDismissMutationError = useCallback(() => {
    setMutationError(null);
  }, []);

  return {
    sprintPending: sprintMutation.isPending,
    mutationError,
    onDismissMutationError,
    ...callbacks,
  };
}

export function useDailyLogActions(sprint: DailySprintDto | undefined) {
  const queryClient = useQueryClient();
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: DailyLogSaveInput) => {
      const currentSlots = sprint?.slotsJson ?? EMPTY_SLOTS;
      return patchTodaySprint({
        followersSnapshot: input.followersSnapshot,
        bestPostId: input.bestPostId,
        oneStrangeThing: input.oneStrangeThing,
        slotsJson: { ...currentSlots, dailyLogDone: true },
      });
    },
    onSuccess: () => {
      setErrorMessage(null);
      setSavedMessage("5-minute daily log saved.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
    onError: (err) => {
      setSavedMessage(null);
      setErrorMessage(err instanceof Error ? err.message : "Could not save daily log.");
    },
  });

  const onSave = useCallback(
    (input: DailyLogSaveInput) => {
      setSavedMessage(null);
      setErrorMessage(null);
      mutation.mutate(input);
    },
    [mutation],
  );

  return { isPending: mutation.isPending, savedMessage, errorMessage, onSave };
}

export function useTomorrowLineForm() {
  const queryClient = useQueryClient();
  const [lineDraft, setLineDraft] = useState("");
  const [lineError, setLineError] = useState<string | null>(null);
  const lineMutation = useMutation({
    mutationFn: addTomorrowLine,
    onSuccess: () => {
      setLineDraft("");
      setLineError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.today });
    },
    onError: (err) => {
      setLineError(err instanceof Error ? err.message : "Could not save line.");
    },
  });
  const onSubmitLine = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = lineDraft.trim();
      if (trimmed.length === 0) {
        setLineError("Write one concrete line before saving.");
        return;
      }
      setLineError(null);
      lineMutation.mutate(trimmed);
    },
    [lineDraft, lineMutation],
  );
  return { lineDraft, setLineDraft, lineError, linePending: lineMutation.isPending, onSubmitLine };
}
