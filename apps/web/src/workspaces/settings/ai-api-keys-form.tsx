import { Button } from "@ui-sdk/react/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import { type SyntheticEvent, useCallback, useMemo } from "react";
import {
  BTN_PRIMARY,
  CheckIcon,
  ChevronDownIcon,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PasswordField,
  SELECT_ITEM_PORCELAIN,
} from "../../components/ui";
import type { ProviderSummaryDto } from "../../lib";

const PROVIDER_COMBOBOX_POPUP =
  "z-50 max-h-[min(320px,var(--available-height,320px))] w-[min(92vw,max(var(--anchor-width,320px),320px))] overflow-hidden rounded-[8px] border border-[#24345e] bg-white text-[#0f172a] data-[presentation=sheet]:w-full data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:border-x-0 data-[presentation=sheet]:border-b-0";

function ApiKeyProviderOption({ provider }: { readonly provider: ProviderSummaryDto }) {
  const keywords = useMemo(
    () => [provider.id, provider.name, provider.connected ? "connected" : ""],
    [provider.connected, provider.id, provider.name],
  );
  return (
    <ComboboxItem
      className={SELECT_ITEM_PORCELAIN}
      keywords={keywords}
      label={provider.name}
      value={provider.id}
    >
      <div className="min-w-0 flex-1">
        <span className="truncate font-medium">{provider.name}</span>
        <span className="ml-2 text-[11px] text-[#64748b]">{provider.id}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {provider.authKind === "api_key" ? (
          <span className="rounded-full border border-[#bfdbfe] bg-[#eff4ff] px-2 py-0.5 text-[10px] font-semibold text-[#1548cc]">
            Saved
          </span>
        ) : null}
        <ComboboxItemIndicator>
          <CheckIcon className="h-3.5 w-3.5 text-[#1e5bff]" />
        </ComboboxItemIndicator>
      </div>
    </ComboboxItem>
  );
}

interface ProviderComboboxSelectorProps {
  readonly providers: readonly ProviderSummaryDto[];
  readonly selectedId: string | null;
  readonly onSelect: (next: string | null) => void;
}

function ProviderComboboxSelector({
  providers,
  selectedId,
  onSelect,
}: ProviderComboboxSelectorProps) {
  const itemToLabel = useCallback(
    (id: string) => providers.find((p) => p.id === id)?.name ?? id,
    [providers],
  );
  const comboboxItems = useMemo(
    () => providers.map((p) => ({ value: p.id, label: p.name })),
    [providers],
  );
  return (
    <Combobox
      autoHighlight
      items={comboboxItems}
      itemToLabel={itemToLabel}
      onValueChange={onSelect}
      presentation="auto"
      value={selectedId}
    >
      <div className="space-y-1.5">
        <ComboboxLabel className={FIELD_LABEL_PORCELAIN}>Built-In Provider</ComboboxLabel>
        <div className="flex items-stretch gap-1.5">
          <ComboboxInput
            className={PORCELAIN_INPUT}
            placeholder="Search providers (Anthropic, OpenAI, xAI, Groq, DeepSeek…)"
          />
          <ComboboxTrigger
            aria-label="Show built-in providers"
            className="inline-flex shrink-0 items-center justify-center rounded-[6px] border border-[#cbd5e1] bg-white px-2.5 text-[#475569] hover:border-[#1e5bff] hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e5bff]"
          >
            <ChevronDownIcon className="h-4 w-4" />
          </ComboboxTrigger>
        </div>
      </div>
      <ComboboxContent className={PROVIDER_COMBOBOX_POPUP} sideOffset={6}>
        <ComboboxEmpty className="px-3 py-5 text-center text-[13px] text-[#64748b]">
          No matching built-in providers.
        </ComboboxEmpty>
        <ComboboxList className="max-h-[260px] overflow-y-auto p-1.5">
          {providers.map((provider) => (
            <ApiKeyProviderOption key={provider.id} provider={provider} />
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

export interface ApiKeyEntryFormProps {
  readonly apiKeyProviders: readonly ProviderSummaryDto[];
  readonly selectedProviderId: string | null;
  readonly apiKeyInput: string;
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly isSaving: boolean;
  readonly onSelectProvider: (next: string | null) => void;
  readonly onApiKeyChange: (next: string) => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

export function ApiKeyEntryForm(p: ApiKeyEntryFormProps) {
  const selectedProvider = p.apiKeyProviders.find((item) => item.id === p.selectedProviderId);
  return (
    <form className={PORCELAIN_CARD} onSubmit={p.onSubmit}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h3 className="text-[15px] font-bold text-[#0f172a]">Built-In Provider API Keys</h3>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Search across {String(p.apiKeyProviders.length)} built-in providers. Keys are stored
          locally with 0600 permissions and never returned to the browser.
        </p>
      </div>
      <div className="space-y-4 p-5">
        <ProviderComboboxSelector
          onSelect={p.onSelectProvider}
          providers={p.apiKeyProviders}
          selectedId={p.selectedProviderId}
        />
        <PasswordField
          description={
            selectedProvider?.authKind === "api_key"
              ? `A key is already saved for ${selectedProvider.name}. Saving a new key replaces it.`
              : "Stored only in local auth.json — never written to SQLite or git."
          }
          label={
            selectedProvider === undefined ? "Provider API Key" : `${selectedProvider.name} API Key`
          }
          name="aiProviderApiKey"
          onValueChange={p.onApiKeyChange}
          placeholder="Paste API key…"
          toggleLabel="Show provider API key"
          value={p.apiKeyInput}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <FormStatusLine
          errorMessage={p.errorMessage}
          idleMessage="Environment variables (e.g. ANTHROPIC_API_KEY) are also detected automatically."
          savedMessage={p.savedMessage}
        />
        <Button className={BTN_PRIMARY} disabled={p.isSaving} type="submit">
          {p.isSaving ? "Saving…" : "Save API Key"}
        </Button>
      </div>
    </form>
  );
}
