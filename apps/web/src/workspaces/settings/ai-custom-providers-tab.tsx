import { Button } from "@ui-sdk/react/button";
import { useCallback, useMemo } from "react";
import {
  BTN_DANGER_PORCELAIN,
  BTN_PORCELAIN_SECONDARY,
  PORCELAIN_CARD,
  TrashIcon,
} from "../../components/ui";
import type { ProviderSummaryDto } from "../../lib";
import { AiCustomProviderForm } from "./ai-custom-provider-form";
import { getCustomProviders } from "./ai-provider-helpers";
import { useCustomProvidersController } from "./use-custom-providers-controller";

function CustomProviderRowMeta({ provider }: { readonly provider: ProviderSummaryDto }) {
  return (
    <div className="min-w-0 flex-1 space-y-0.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[14px] font-bold text-[#0f172a]">{provider.name}</span>
        <span className="rounded-full border border-[#fcd34d] bg-[#fffbeb] px-2 py-0.5 text-[11px] font-semibold text-[#92400e]">
          Custom · {provider.id}
        </span>
      </div>
      <p className="tnum truncate text-[12px] text-[#475569]">
        {provider.baseUrl ?? "No base URL"} · {String(provider.modelCount)}{" "}
        {provider.modelCount === 1 ? "model" : "models"}
      </p>
    </div>
  );
}

function CustomProviderListRow(p: {
  readonly provider: ProviderSummaryDto;
  readonly isDeleting: boolean;
  readonly isLoadingEdit: boolean;
  readonly onEdit: (provider: ProviderSummaryDto) => void;
  readonly onDelete: (providerId: string) => void;
}) {
  const handleEdit = useCallback(() => {
    p.onEdit(p.provider);
  }, [p]);
  const handleDelete = useCallback(() => {
    p.onDelete(p.provider.id);
  }, [p]);
  return (
    <li
      className="flex flex-col gap-3 border-b border-[#cbd5e1] px-5 py-3.5 last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
      data-testid={`custom-provider-row-${p.provider.id}`}
    >
      <CustomProviderRowMeta provider={p.provider} />
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PORCELAIN_SECONDARY} disabled={p.isLoadingEdit} onClick={handleEdit}>
          {p.isLoadingEdit ? "Loading…" : `Edit ${p.provider.name}`}
        </Button>
        <Button
          className={BTN_DANGER_PORCELAIN}
          data-agent-confirm={`Deletes custom provider ${p.provider.name} from models.json`}
          disabled={p.isDeleting}
          onClick={handleDelete}
        >
          <TrashIcon className="h-3.5 w-3.5" />
          {p.isDeleting ? "Deleting…" : `Delete ${p.provider.name}`}
        </Button>
      </div>
    </li>
  );
}

export interface AiCustomProvidersTabProps {
  readonly providers: readonly ProviderSummaryDto[];
}

export function AiCustomProvidersTab({ providers }: AiCustomProvidersTabProps) {
  const customProviders = useMemo(() => getCustomProviders(providers), [providers]);
  const ctrl = useCustomProvidersController();

  return (
    <div className="space-y-5">
      <div className={PORCELAIN_CARD}>
        <div className="border-b border-[#cbd5e1] px-5 py-3.5">
          <h4 className="text-[14px] font-bold text-[#0f172a]">
            Configured Custom Providers ({String(customProviders.length)})
          </h4>
        </div>
        {customProviders.length === 0 ? (
          <p className="px-5 py-4 text-[13px] text-[#475569]">
            No custom providers configured yet. Use the Ollama or LM Studio preset below, or add any
            OpenAI/Anthropic/Google/Mistral-compatible endpoint.
          </p>
        ) : (
          <ul aria-label="Configured custom providers">
            {customProviders.map((provider) => (
              <CustomProviderListRow
                key={provider.id}
                isDeleting={ctrl.deletingId === provider.id}
                isLoadingEdit={ctrl.loadingEditId === provider.id}
                onDelete={ctrl.onDeleteClick}
                onEdit={ctrl.onEditClick}
                provider={provider}
              />
            ))}
          </ul>
        )}
      </div>

      <AiCustomProviderForm
        {...ctrl.fields}
        draft={ctrl.draft}
        errorMessage={ctrl.errorMessage}
        isEditing={ctrl.isEditing}
        isSaving={ctrl.isSaving}
        onLoadLmStudioPreset={ctrl.onLoadLmStudioPreset}
        onLoadOllamaPreset={ctrl.onLoadOllamaPreset}
        onResetForm={ctrl.onResetForm}
        onSubmit={ctrl.onSubmit}
        savedMessage={ctrl.savedMessage}
      />
    </div>
  );
}
