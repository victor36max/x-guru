import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo, useState } from "react";
import {
  type ModelSummaryDto,
  type ThinkingLevel,
  aiQueryKeys,
  fetchAiModels,
  fetchAiProviders,
  patchAiDefaults,
} from "../lib";
import {
  ModelComboboxControl,
  ModelPickerEmptyState,
  ModelPickerSkeleton,
  PickerStatusFeedback,
} from "./model-picker-controls";
import {
  type ModelPickerValue,
  THINKING_LABELS,
  clampThinkingLevel,
  decodeModelKey,
  encodeModelKey,
  getAllowedThinkingLevels,
  groupModelsByProvider,
} from "./model-picker-helpers";
import { SelectedProviderSummary, ThinkingLevelSelector } from "./model-picker-thinking";
import { BTN_SECONDARY } from "./ui-styles";

export type { ModelPickerValue };

export interface ModelPickerProps {
  readonly value?: ModelPickerValue;
  readonly onChange?: (next: ModelPickerValue) => void;
  readonly persistDefaults?: boolean;
  readonly disabled?: boolean;
  readonly surface?: "porcelain" | "enamel";
  readonly compact?: boolean;
  readonly showConfigureLink?: boolean;
  readonly label?: string;
  readonly className?: string;
}

const isThinkingLevelValue = (raw: string): raw is ThinkingLevel => raw in THINKING_LABELS;

function usePersistDefaults(onSaved: () => void, onFailed: (message: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (next: ModelPickerValue) =>
      patchAiDefaults({
        providerId: next.providerId,
        modelId: next.modelId,
        thinkingLevel: next.thinkingLevel,
      }),
    onSuccess: () => {
      onSaved();
      void queryClient.invalidateQueries({ queryKey: aiQueryKeys.models });
      void queryClient.invalidateQueries({ queryKey: aiQueryKeys.providers });
    },
    onError: (err) => {
      onFailed(err instanceof Error ? err.message : "Could not save default model.");
    },
  });
}

function findModelByKey(
  models: readonly ModelSummaryDto[],
  key: string,
): { readonly label: string; readonly model: ModelSummaryDto | undefined } {
  const decoded = decodeModelKey(key);
  if (decoded === null) {
    return { label: key, model: undefined };
  }
  const model = models.find((m) => m.provider === decoded.providerId && m.id === decoded.modelId);
  return { label: model?.name ?? decoded.modelId, model };
}

function usePickerCallbacks(
  models: readonly ModelSummaryDto[],
  current: ModelPickerValue,
  selectedModel: ModelSummaryDto | undefined,
  commitSelection: (next: ModelPickerValue) => void,
) {
  const onModelKeyChange = useCallback(
    (nextKey: string | null) => {
      const decoded = decodeModelKey(nextKey);
      if (decoded === null) {
        commitSelection({ providerId: null, modelId: null, thinkingLevel: "off" });
        return;
      }
      const nextModel = models.find(
        (m) => m.provider === decoded.providerId && m.id === decoded.modelId,
      );
      commitSelection({
        providerId: decoded.providerId,
        modelId: decoded.modelId,
        thinkingLevel: clampThinkingLevel(current.thinkingLevel, nextModel),
      });
    },
    [commitSelection, current, models],
  );
  const onThinkingChange = useCallback(
    (nextLevel: string | null) => {
      if (nextLevel !== null && isThinkingLevelValue(nextLevel)) {
        commitSelection({
          providerId: current.providerId,
          modelId: current.modelId,
          thinkingLevel: clampThinkingLevel(nextLevel, selectedModel),
        });
      }
    },
    [commitSelection, current, selectedModel],
  );
  const itemToLabel = useCallback((key: string) => findModelByKey(models, key).label, [models]);
  return { onModelKeyChange, onThinkingChange, itemToLabel };
}

function useModelPickerData() {
  const modelsQuery = useQuery({
    queryKey: aiQueryKeys.models,
    queryFn: () => fetchAiModels({ configuredOnly: true }),
    staleTime: 15_000,
  });
  const providersQuery = useQuery({
    queryKey: aiQueryKeys.providers,
    queryFn: fetchAiProviders,
    staleTime: 15_000,
  });
  const models = useMemo(() => modelsQuery.data?.models ?? [], [modelsQuery.data?.models]);
  const providers = useMemo(
    () => providersQuery.data?.providers ?? [],
    [providersQuery.data?.providers],
  );
  const groups = useMemo(() => groupModelsByProvider(models, providers), [models, providers]);
  const handleRetry = useCallback(() => {
    void modelsQuery.refetch();
    void providersQuery.refetch();
  }, [modelsQuery, providersQuery]);
  return { modelsQuery, models, groups, defaults: modelsQuery.data?.defaults, handleRetry };
}

function useModelPickerState(props: ModelPickerProps) {
  const data = useModelPickerData();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const shouldPersist = props.persistDefaults ?? props.value === undefined;
  const onSaved = useCallback(() => {
    setStatusMessage("Default model settings saved.");
    setErrorMessage(null);
  }, []);
  const onFailed = useCallback((message: string) => {
    setStatusMessage(null);
    setErrorMessage(message);
  }, []);
  const saveMutation = usePersistDefaults(onSaved, onFailed);
  const current = useMemo<ModelPickerValue>(
    () => props.value ?? data.defaults ?? { providerId: null, modelId: null, thinkingLevel: "off" },
    [data.defaults, props.value],
  );
  const selectedModel = useMemo(
    () => data.models.find((m) => m.provider === current.providerId && m.id === current.modelId),
    [current.modelId, current.providerId, data.models],
  );
  const commitSelection = useCallback(
    (next: ModelPickerValue) => {
      props.onChange?.(next);
      if (shouldPersist) {
        setStatusMessage(null);
        setErrorMessage(null);
        saveMutation.mutate(next);
      }
    },
    [props, saveMutation, shouldPersist],
  );
  const handlers = usePickerCallbacks(data.models, current, selectedModel, commitSelection);
  return {
    ...data,
    selectedModel,
    allowedLevels: getAllowedThinkingLevels(selectedModel),
    effectiveThinking: clampThinkingLevel(current.thinkingLevel, selectedModel),
    selectedKey:
      selectedModel === undefined ? null : encodeModelKey(selectedModel.provider, selectedModel.id),
    handlers,
    statusMessage,
    errorMessage,
    isSaving: saveMutation.isPending,
    shouldPersist,
  };
}

interface ModelPickerContentProps {
  readonly props: ModelPickerProps;
  readonly surface: "porcelain" | "enamel";
  readonly compact: boolean;
  readonly s: ReturnType<typeof useModelPickerState>;
}

function ModelPickerContent({ props, surface, compact, s }: ModelPickerContentProps) {
  const isDisabled = props.disabled === true || s.isSaving;
  const selectedGroup = s.groups.find((g) => g.providerId === s.selectedModel?.provider);
  const gridClass =
    s.allowedLevels.length > 0 && !compact
      ? "grid grid-cols-1 gap-3 md:grid-cols-[1.6fr_1fr]"
      : "grid grid-cols-1 gap-3";
  return (
    <div className={`space-y-2.5 ${props.className ?? ""}`} data-testid="model-picker">
      <div className={gridClass}>
        <ModelComboboxControl
          disabled={isDisabled}
          groups={s.groups}
          itemToLabel={s.handlers.itemToLabel}
          label={props.label ?? "Model"}
          onValueChange={s.handlers.onModelKeyChange}
          selectedKey={s.selectedKey}
          surface={surface}
        />
        {s.allowedLevels.length > 0 ? (
          <ThinkingLevelSelector
            allowedLevels={s.allowedLevels}
            disabled={isDisabled}
            onChange={s.handlers.onThinkingChange}
            surface={surface}
            value={s.effectiveThinking}
          />
        ) : null}
      </div>
      {s.selectedModel === undefined || selectedGroup === undefined || compact ? null : (
        <SelectedProviderSummary
          badge={selectedGroup.badge}
          selectedModel={s.selectedModel}
          selectedProviderName={selectedGroup.providerName}
          surface={surface}
        />
      )}
      <PickerStatusFeedback
        errorMessage={s.errorMessage}
        shouldPersist={s.shouldPersist}
        statusMessage={s.statusMessage}
        surface={surface}
      />
    </div>
  );
}

export function ModelPicker(props: ModelPickerProps) {
  const surface = props.surface ?? "porcelain";
  const s = useModelPickerState(props);
  if (s.modelsQuery.isLoading) {
    return <ModelPickerSkeleton surface={surface} />;
  }
  if (s.modelsQuery.isError) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[#e21d2d] bg-[#111b3e] px-3.5 py-2.5 text-[12px] text-[#fcc2c7]"
        role="alert"
      >
        <span>Could not load available AI models from the local server.</span>
        <Button className={BTN_SECONDARY} onClick={s.handleRetry}>
          Retry
        </Button>
      </div>
    );
  }
  if (s.models.length === 0) {
    return (
      <ModelPickerEmptyState
        showConfigureLink={props.showConfigureLink ?? true}
        surface={surface}
      />
    );
  }
  return (
    <ModelPickerContent compact={props.compact ?? false} props={props} s={s} surface={surface} />
  );
}
