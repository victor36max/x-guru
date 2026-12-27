import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import type { SyntheticEvent } from "react";
import {
  BTN_PORCELAIN_SECONDARY,
  BTN_PRIMARY,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  FormStatusLine,
  PORCELAIN_CARD,
  PORCELAIN_INPUT,
  PasswordField,
  PlusIcon,
  SWITCH_THUMB,
  SWITCH_TRACK,
  SelectField,
} from "../../components/ui";
import type { CustomModelDraftRow, CustomProviderFormDraft } from "./ai-custom-provider-helpers";
import { HeaderRowEditor, ModelRowEditor } from "./ai-custom-provider-rows";
import { COMPATIBLE_API_OPTIONS } from "./ai-provider-helpers";

export interface AiCustomProviderFormProps {
  readonly draft: CustomProviderFormDraft;
  readonly isEditing: boolean;
  readonly isSaving: boolean;
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly onProviderIdChange: (v: string) => void;
  readonly onNameChange: (v: string) => void;
  readonly onApiChange: (v: string | null) => void;
  readonly onBaseUrlChange: (v: string) => void;
  readonly onApiKeyChange: (v: string) => void;
  readonly onClearApiKeyChange: (v: boolean) => void;
  readonly onClearHeadersChange: (v: boolean) => void;
  readonly onAddHeader: () => void;
  readonly onHeaderChange: (
    key: string,
    field: "headerName" | "headerValue",
    value: string,
  ) => void;
  readonly onRemoveHeader: (key: string) => void;
  readonly onAddModel: () => void;
  readonly onModelChange: (key: string, patch: Partial<Omit<CustomModelDraftRow, "key">>) => void;
  readonly onRemoveModel: (key: string) => void;
  readonly onLoadOllamaPreset: () => void;
  readonly onLoadLmStudioPreset: () => void;
  readonly onResetForm: () => void;
  readonly onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

function CustomProviderFormHeader(p: AiCustomProviderFormProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#cbd5e1] px-5 py-4">
      <div>
        <h3 className="text-[15px] font-bold text-[#0f172a]">
          {p.isEditing
            ? `Edit Custom Provider (${p.draft.providerId})`
            : "Add Custom Provider (models.json)"}
        </h3>
        <p className="mt-0.5 text-[13px] text-[#475569]">
          Connect Ollama, LM Studio, vLLM, LiteLLM, or private proxies across all 5 compatible wire
          APIs.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onLoadOllamaPreset}>
          Ollama Preset
        </Button>
        <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onLoadLmStudioPreset}>
          LM Studio Preset
        </Button>
        {p.isEditing ? (
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onResetForm}>
            New Provider
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function CustomProviderIdentityFields(p: AiCustomProviderFormProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field className="space-y-1.5" name="customProviderId">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Provider ID</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          disabled={p.isEditing}
          onValueChange={p.onProviderIdChange}
          placeholder="ollama"
          value={p.draft.providerId}
        />
        <FieldDescription className={FIELD_DESC_PORCELAIN}>
          Lowercase slug saved in models.json (letters, numbers, ., _, -).
        </FieldDescription>
      </Field>
      <Field className="space-y-1.5" name="customProviderName">
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Display Name</FieldLabel>
        <Input
          className={PORCELAIN_INPUT}
          onValueChange={p.onNameChange}
          placeholder="Local Ollama"
          value={p.draft.name}
        />
      </Field>
    </div>
  );
}

function CustomProviderApiKeyField(p: AiCustomProviderFormProps) {
  const hasSavedKey = p.isEditing && p.draft.hasExistingApiKey;
  return (
    <>
      <PasswordField
        description={
          hasSavedKey
            ? "An API key is saved in models.json. Leave blank to keep it, enter a new key to replace it, or toggle Clear saved API key."
            : "Optional — leave blank or dummy for local Ollama/LM Studio. Supports $ENV_VAR references."
        }
        label="API Key (Optional)"
        name="customProviderApiKey"
        onValueChange={p.onApiKeyChange}
        placeholder={
          hasSavedKey
            ? "Leave blank to keep existing API key"
            : "Optional — leave blank for local Ollama"
        }
        toggleLabel="Show custom provider API key"
        value={p.draft.apiKey}
      />
      {hasSavedKey && p.draft.apiKey.trim().length === 0 ? (
        <Field className="flex items-center gap-2.5">
          <Switch
            checked={p.draft.clearApiKey}
            className={SWITCH_TRACK}
            onCheckedChange={p.onClearApiKeyChange}
          >
            <SwitchThumb className={SWITCH_THUMB} />
          </Switch>
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Clear saved API key</FieldLabel>
        </Field>
      ) : null}
    </>
  );
}

function CustomProviderEndpointFields(p: AiCustomProviderFormProps) {
  return (
    <>
      <CustomProviderIdentityFields {...p} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SelectField
          items={COMPATIBLE_API_OPTIONS}
          label="Wire API"
          onValueChange={p.onApiChange}
          value={p.draft.api}
        />
        <Field className="space-y-1.5" name="customProviderBaseUrl">
          <FieldLabel className={FIELD_LABEL_PORCELAIN}>Base URL</FieldLabel>
          <Input
            className={PORCELAIN_INPUT}
            onValueChange={p.onBaseUrlChange}
            placeholder="http://127.0.0.1:11434/v1"
            value={p.draft.baseUrl}
          />
        </Field>
      </div>
      <CustomProviderApiKeyField {...p} />
    </>
  );
}

function CustomProviderPreservedHeadersBox(p: AiCustomProviderFormProps) {
  if (!p.isEditing || p.draft.existingHeaderNames.length === 0 || p.draft.headers.length > 0) {
    return null;
  }
  return (
    <div
      className="space-y-2 rounded-[6px] border border-[#cbd5e1] bg-white px-3.5 py-2.5 text-[12px] text-[#334155]"
      data-testid="custom-preserved-headers-note"
    >
      <p>
        Saved headers preserved on save:{" "}
        <span className="font-semibold text-[#0f172a]">
          {p.draft.existingHeaderNames.join(", ")}
        </span>
        . Add rows to replace them, or toggle Clear saved headers.
      </p>
      <Field className="flex items-center gap-2.5">
        <Switch
          checked={p.draft.clearHeaders}
          className={SWITCH_TRACK}
          onCheckedChange={p.onClearHeadersChange}
        >
          <SwitchThumb className={SWITCH_THUMB} />
        </Switch>
        <FieldLabel className={FIELD_LABEL_PORCELAIN}>Clear saved headers</FieldLabel>
      </Field>
    </div>
  );
}

function CustomProviderDynamicLists(p: AiCustomProviderFormProps) {
  return (
    <>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className={FIELD_LABEL_PORCELAIN}>Custom Headers (Optional)</span>
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onAddHeader}>
            <PlusIcon className="h-3.5 w-3.5" />
            Add Header
          </Button>
        </div>
        <CustomProviderPreservedHeadersBox {...p} />
        {p.draft.headers.map((row, idx) => (
          <HeaderRowEditor
            key={row.key}
            index={idx}
            onChange={p.onHeaderChange}
            onRemove={p.onRemoveHeader}
            row={row}
          />
        ))}
      </div>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className={FIELD_LABEL_PORCELAIN}>Models</span>
          <Button className={BTN_PORCELAIN_SECONDARY} onClick={p.onAddModel}>
            <PlusIcon className="h-3.5 w-3.5" />
            Add Model
          </Button>
        </div>
        {p.draft.models.map((row, idx) => (
          <ModelRowEditor
            key={row.key}
            canRemove={p.draft.models.length > 1}
            index={idx}
            onChange={p.onModelChange}
            onRemove={p.onRemoveModel}
            row={row}
          />
        ))}
      </div>
    </>
  );
}

export function AiCustomProviderForm(p: AiCustomProviderFormProps) {
  return (
    <form className={PORCELAIN_CARD} onSubmit={p.onSubmit}>
      <CustomProviderFormHeader {...p} />
      <div className="space-y-4 p-5">
        <CustomProviderEndpointFields {...p} />
        <CustomProviderDynamicLists {...p} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#cbd5e1] bg-[#f1f5f9] px-5 py-3.5">
        <FormStatusLine
          errorMessage={p.errorMessage}
          idleMessage="Saved atomically to models.json and loaded immediately into Model Picker."
          savedMessage={p.savedMessage}
        />
        <Button className={BTN_PRIMARY} disabled={p.isSaving} type="submit">
          {p.isSaving ? "Saving…" : p.isEditing ? "Update Custom Provider" : "Save Custom Provider"}
        </Button>
      </div>
    </form>
  );
}
