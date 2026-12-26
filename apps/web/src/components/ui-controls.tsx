import { Checkbox, CheckboxIndicator, type CheckedState } from "@ui-sdk/react/checkbox";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { CheckIcon, ChevronDownIcon, EyeIcon, EyeOffIcon } from "./icons";
import {
  BTN_PORCELAIN_SECONDARY,
  CHECKBOX_PORCELAIN,
  FIELD_DESC_PORCELAIN,
  FIELD_LABEL_PORCELAIN,
  PORCELAIN_INPUT,
  SELECT_CONTENT_PORCELAIN,
  SELECT_ITEM_PORCELAIN,
  SELECT_TRIGGER_PORCELAIN,
} from "./ui-styles";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

export interface SelectFieldProps<T extends string = string> {
  readonly label: string;
  readonly value: T;
  readonly items: SelectOption<T>[];
  readonly onValueChange: (next: string | null) => void;
  readonly description?: string;
}

export function SelectField<T extends string>({
  label,
  value,
  items,
  onValueChange,
  description,
}: SelectFieldProps<T>) {
  return (
    <Field className="space-y-1.5">
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>{label}</FieldLabel>
      <Select items={items} onValueChange={onValueChange} value={value}>
        <SelectTrigger className={SELECT_TRIGGER_PORCELAIN}>
          <SelectValue />
          <ChevronDownIcon className="h-4 w-4 text-[#475569]" />
        </SelectTrigger>
        <SelectContent className={SELECT_CONTENT_PORCELAIN}>
          {items.map((item) => (
            <SelectItem key={item.value} className={SELECT_ITEM_PORCELAIN} value={item.value}>
              <span>{item.label}</span>
              <SelectItemIndicator>
                <CheckIcon className="h-3.5 w-3.5 text-[#1e5bff]" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description === undefined ? null : (
        <FieldDescription className={FIELD_DESC_PORCELAIN}>{description}</FieldDescription>
      )}
    </Field>
  );
}

export interface CheckboxFieldProps {
  readonly label: string;
  readonly description?: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onCheckedChange: (checked: CheckedState) => void;
  readonly surface?: "porcelain" | "enamel";
  readonly className?: string;
}

export function CheckboxField({
  label,
  description,
  checked,
  disabled = false,
  onCheckedChange,
  surface = "porcelain",
  className = "flex items-start gap-2.5 rounded-[6px] border border-[#cbd5e1] bg-white p-3",
}: CheckboxFieldProps) {
  const labelClass =
    surface === "enamel"
      ? "cursor-pointer text-[13px] font-medium text-[#dbe4f5]"
      : "cursor-pointer text-[13px] font-bold text-[#0f172a]";
  const descClass =
    surface === "enamel" ? "text-[12px] text-[#94a3b8]" : "text-[12px] text-[#475569]";

  return (
    <Field className={className}>
      <Checkbox
        checked={checked}
        className={`${CHECKBOX_PORCELAIN} mt-0.5`}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      >
        <CheckboxIndicator>
          <CheckIcon className="h-3 w-3" />
        </CheckboxIndicator>
      </Checkbox>
      <div className="min-w-0 flex-1 space-y-0.5">
        <FieldLabel className={labelClass}>{label}</FieldLabel>
        {description === undefined ? null : (
          <FieldDescription className={descClass}>{description}</FieldDescription>
        )}
      </div>
    </Field>
  );
}

function renderEyeIcon(state: { readonly visible: boolean }) {
  return state.visible ? (
    <EyeOffIcon className="h-4 w-4 text-[#475569]" />
  ) : (
    <EyeIcon className="h-4 w-4 text-[#475569]" />
  );
}

export interface PasswordFieldProps {
  readonly name: string;
  readonly label: string;
  readonly toggleLabel: string;
  readonly value: string;
  readonly placeholder: string;
  readonly description?: string;
  readonly onValueChange: (value: string) => void;
}

export function PasswordField({
  name,
  label,
  toggleLabel,
  value,
  placeholder,
  description,
  onValueChange,
}: PasswordFieldProps) {
  return (
    <Field className="space-y-1.5" name={name}>
      <FieldLabel className={FIELD_LABEL_PORCELAIN}>{label}</FieldLabel>
      <PasswordInput
        className="flex items-center gap-2"
        data-agent-secret=""
        onValueChange={onValueChange}
        value={value}
      >
        <PasswordInputControl className={PORCELAIN_INPUT} placeholder={placeholder} />
        <PasswordInputToggle aria-label={toggleLabel} className={BTN_PORCELAIN_SECONDARY}>
          {renderEyeIcon}
        </PasswordInputToggle>
      </PasswordInput>
      {description === undefined ? null : (
        <FieldDescription className={FIELD_DESC_PORCELAIN}>{description}</FieldDescription>
      )}
    </Field>
  );
}

export interface ProgressBarFieldProps {
  readonly label: string;
  readonly value: number;
  readonly max: number;
  readonly valueText: string;
  readonly tone?: "cobalt" | "green" | "amber" | "scarlet";
  readonly surface?: "porcelain" | "enamel";
}

const PROGRESS_TONES = {
  cobalt: "bg-[#1e5bff]",
  green: "bg-[#22b14c]",
  amber: "bg-[#ffc20e]",
  scarlet: "bg-[#e21d2d]",
} as const;

export function ProgressBarField({
  label,
  value,
  max,
  valueText,
  tone = "cobalt",
  surface = "porcelain",
}: ProgressBarFieldProps) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(safeMax, value));
  const labelClass =
    surface === "enamel"
      ? "text-[12px] font-semibold text-[#dbe4f5]"
      : "text-[12px] font-semibold text-[#0f172a]";
  const valClass =
    surface === "enamel"
      ? "tnum text-[12px] font-bold text-[#f8fafc]"
      : "tnum text-[12px] font-bold text-[#0f172a]";
  const trackClass =
    surface === "enamel"
      ? "h-2 w-full overflow-hidden rounded-full bg-[#080e24] border border-[#24345e]"
      : "h-2 w-full overflow-hidden rounded-full bg-[#e2e8f0]";

  return (
    <Progress className="space-y-1.5" max={safeMax} value={clamped}>
      <div className="flex items-center justify-between gap-2">
        <ProgressLabel className={labelClass}>{label}</ProgressLabel>
        <ProgressValue className={valClass}>{valueText}</ProgressValue>
      </div>
      <ProgressTrack className={trackClass}>
        <ProgressIndicator
          className={`h-full rounded-full transition-[width] duration-150 ${PROGRESS_TONES[tone]}`}
        />
      </ProgressTrack>
    </Progress>
  );
}

export interface FormStatusLineProps {
  readonly savedMessage: string | null;
  readonly errorMessage: string | null;
  readonly idleMessage: string;
}

export function FormStatusLine({ savedMessage, errorMessage, idleMessage }: FormStatusLineProps) {
  if (errorMessage !== null) {
    return (
      <output className="text-[13px] font-semibold text-[#b31623]" role="alert">
        {errorMessage}
      </output>
    );
  }
  if (savedMessage !== null) {
    return <output className="text-[13px] font-semibold text-[#125c28]">{savedMessage}</output>;
  }
  return <span className="text-[13px] text-[#475569]">{idleMessage}</span>;
}
