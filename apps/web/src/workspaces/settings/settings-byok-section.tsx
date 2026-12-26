import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import { useSyncedDraft } from "./use-synced-draft";
import {
  BTN_PRIMARY,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PasswordField,
  SelectField,
} from "../../components/ui";
import {
  type AccountProfileDto,
  type CredentialsStatusDto,
  patchProfile,
  queryKeys,
  saveCredentials,
} from "../../lib";

type ByokSelectValue = "none" | "grok" | "claude" | "openai" | "gemini";
type ActiveByokProvider = Exclude<ByokSelectValue, "none">;

const BYOK_PROVIDER_ITEMS: { value: ByokSelectValue; label: string }[] = [
  { value: "none", label: "None — Use Coding Agents ($0 extra spend)" },
  { value: "grok", label: "Grok (xAI)" },
  { value: "claude", label: "Claude (Anthropic)" },
  { value: "openai", label: "OpenAI" },
  { value: "gemini", label: "Gemini (Google)" },
];

const DEFAULT_MODEL: Readonly<Record<ActiveByokProvider, string>> = {
  grok: "grok-4",
  claude: "claude-sonnet-4-5",
  openai: "gpt-4.1",
  gemini: "gemini-2.5-pro",
};

const KEY_FIELD: Readonly<
  Record<ActiveByokProvider, "grokApiKey" | "claudeApiKey" | "openaiApiKey" | "geminiApiKey">
> = {
  grok: "grokApiKey",
  claude: "claudeApiKey",
  openai: "openaiApiKey",
  gemini: "geminiApiKey",
};

const isByokSelectValue = (v: string): v is ByokSelectValue =>
  v === "none" || v === "grok" || v === "claude" || v === "openai" || v === "gemini";

interface ByokDetailsProps {
  readonly provider: ActiveByokProvider;
  readonly model: string;
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly hasKey: boolean;
  readonly onModelChange: (v: string) => void;
  readonly onBaseUrlChange: (v: string) => void;
  readonly onApiKeyChange: (v: string) => void;
}

function ByokProviderDetails(p: ByokDetailsProps) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field className="space-y-1.5" name="byokModel">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Model Identifier</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onModelChange}
            placeholder={DEFAULT_MODEL[p.provider]}
            value={p.model}
          />
        </Field>
        <Field className="space-y-1.5" name="byokBaseUrl">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Custom Base URL (Optional)</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onBaseUrlChange}
            placeholder="Leave blank for official HTTPS endpoint"
            value={p.baseUrl}
          />
        </Field>
      </div>
      <PasswordField
        description="Saved to your local credentials file only — never written to SQLite."
        label={`Provider API Key (${p.hasKey ? "Configured — enter to replace" : "Optional"})`}
        name="byokApiKey"
        onValueChange={p.onApiKeyChange}
        placeholder={`Paste ${p.provider} API key…`}
        toggleLabel="Show BYOK API key"
        value={p.apiKey}
      />
    </>
  );
}

async function persistByokSelection(
  provider: ByokSelectValue,
  model: string,
  baseUrl: string,
  apiKey: string,
) {
  if (provider === "none") {
    await patchProfile({ byokLlmConfigJson: null });
    return;
  }
  const trimmedModel = model.trim() || DEFAULT_MODEL[provider];
  const trimmedBaseUrl = baseUrl.trim();
  await patchProfile({
    byokLlmConfigJson:
      trimmedBaseUrl.length === 0
        ? { provider, model: trimmedModel }
        : { provider, model: trimmedModel, baseUrl: trimmedBaseUrl },
  });
  if (apiKey.trim().length > 0) {
    await saveCredentials({ byok: { [KEY_FIELD[provider]]: apiKey.trim() } });
  }
}

function resolveInitialProvider(profile: AccountProfileDto): ByokSelectValue {
  return profile.byokLlmConfigJson !== null && isByokSelectValue(profile.byokLlmConfigJson.provider)
    ? profile.byokLlmConfigJson.provider
    : "none";
}

function useByokMutation(
  provider: ByokSelectValue,
  model: string,
  baseUrl: string,
  apiKey: string,
  onDone: () => void,
  onFail: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => persistByokSelection(provider, model, baseUrl, apiKey),
    onSuccess: () => {
      onDone();
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    },
    onError: (err) => {
      onFail(err instanceof Error ? err.message : "Could not save BYOK configuration.");
    },
  });
}

interface ByokDraftValues {
  readonly provider: ByokSelectValue;
  readonly model: string;
  readonly baseUrl: string;
}

function useByokDraft(profile: AccountProfileDto) {
  const source = useMemo<ByokDraftValues>(
    () => ({
      provider: resolveInitialProvider(profile),
      model: profile.byokLlmConfigJson?.model ?? "",
      baseUrl: profile.byokLlmConfigJson?.baseUrl ?? "",
    }),
    [profile],
  );
  const { value, updateValue, resetDraft } = useSyncedDraft(source, profile.updatedAt);
  const setModel = useCallback(
    (model: string) => {
      updateValue((curr) => ({ ...curr, model }));
    },
    [updateValue],
  );
  const setBaseUrl = useCallback(
    (baseUrl: string) => {
      updateValue((curr) => ({ ...curr, baseUrl }));
    },
    [updateValue],
  );
  const onProviderChange = useCallback(
    (next: string | null) => {
      if (next !== null && isByokSelectValue(next)) {
        updateValue((curr) => ({
          ...curr,
          provider: next,
          model:
            next !== "none" && curr.model.trim().length === 0 ? DEFAULT_MODEL[next] : curr.model,
        }));
      }
    },
    [updateValue],
  );
  return { ...value, setModel, setBaseUrl, onProviderChange, resetDraft };
}

function useByokForm(profile: AccountProfileDto) {
  const d = useByokDraft(profile);
  const [apiKey, setApiKey] = useState("");
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onDone = useCallback(() => {
    d.resetDraft();
    setApiKey("");
    setSavedNotice("BYOK LLM configuration saved.");
    setErrorMessage(null);
  }, [d]);
  const onFail = useCallback((msg: string) => {
    setSavedNotice(null);
    setErrorMessage(msg);
  }, []);
  const mutation = useByokMutation(d.provider, d.model, d.baseUrl, apiKey, onDone, onFail);
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      setErrorMessage(null);
      setSavedNotice(null);
      mutation.mutate();
    },
    [mutation],
  );
  return {
    ...d,
    apiKey,
    setApiKey,
    savedNotice,
    errorMessage,
    isPending: mutation.isPending,
    onSubmit,
  };
}

interface SettingsByokProps {
  readonly profile: AccountProfileDto;
  readonly credentials: CredentialsStatusDto;
}

export function SettingsByokSection({ profile, credentials }: SettingsByokProps) {
  const f = useByokForm(profile);
  const configuredText =
    credentials.byokProvidersConfigured.length === 0
      ? "Configured local keys: none"
      : `Configured local keys: ${credentials.byokProvidersConfigured.join(", ")}`;

  return (
    <form className={PORCELAIN_CARD} onSubmit={f.onSubmit}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">Optional BYOK LLM Provider</h2>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Default $0 workflow uses your coding agents via CLI/MCP.
        </p>
      </div>
      <div className="space-y-4 p-5">
        <SelectField
          description={configuredText}
          items={BYOK_PROVIDER_ITEMS}
          label="BYOK Provider"
          onValueChange={f.onProviderChange}
          value={f.provider}
        />
        {f.provider === "none" ? null : (
          <ByokProviderDetails
            apiKey={f.apiKey}
            baseUrl={f.baseUrl}
            hasKey={credentials.byokProvidersConfigured.includes(f.provider)}
            model={f.model}
            onApiKeyChange={f.setApiKey}
            onBaseUrlChange={f.setBaseUrl}
            onModelChange={f.setModel}
            provider={f.provider}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <FormStatusLine
          errorMessage={f.errorMessage}
          idleMessage="Prompts remain copyable for coding agents with BYOK off."
          savedMessage={f.savedNotice}
        />
        <Button className={BTN_PRIMARY} disabled={f.isPending} type="submit">
          {f.isPending ? "Saving…" : "Save BYOK Settings"}
        </Button>
      </div>
    </form>
  );
}
