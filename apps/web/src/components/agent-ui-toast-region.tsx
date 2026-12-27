import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/react/toast";
import { agentUiToaster } from "../lib/agent-ui-bridge";
import { CloseIcon } from "./ui";

const TOAST_CARD_CLASS =
  "pointer-events-auto flex w-[min(92vw,380px)] items-start gap-3 rounded-[8px] border border-[#24345e] bg-[#111b3e] px-4 py-3 text-[#f8fafc] transition-[opacity,transform] duration-150 data-[type=info]:border-[#1e5bff] data-[type=success]:border-[#22b14c] data-[type=warning]:border-[#ffc20e] data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:translate-y-1 data-ending-style:opacity-0 motion-reduce:transition-none";

const TOAST_DOT_CLASS =
  "mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#1e5bff] in-data-[type=success]:bg-[#22b14c] in-data-[type=warning]:bg-[#ffc20e]";

const TOAST_ACTION_CLASS =
  "mt-2 inline-flex cursor-pointer items-center rounded-[4px] border border-[#1e5bff] bg-[#1e5bff] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors duration-150 hover:bg-[#1548cc] active:bg-[#103194] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:cursor-not-allowed disabled:opacity-45 data-disabled:cursor-not-allowed data-disabled:opacity-45 data-pending:opacity-80";

const TOAST_CLOSE_CLASS =
  "inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-[#24345e] bg-[#080e24] text-[#94a3b8] transition-colors duration-150 hover:border-[#4c7eff] hover:text-white active:bg-[#0b1230] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93c5fd] disabled:cursor-not-allowed disabled:opacity-45 data-disabled:cursor-not-allowed data-disabled:opacity-45 data-pending:opacity-80";

function renderAgentToastItem(item: { readonly action?: unknown }) {
  return (
    <Toast className={TOAST_CARD_CLASS} data-testid="agent-ui-toast">
      <span aria-hidden="true" className={TOAST_DOT_CLASS} />
      <div className="min-w-0 flex-1">
        <ToastTitle className="text-[13px] font-bold leading-[1.3] text-[#f8fafc]" />
        <ToastDescription className="mt-1 text-[12px] leading-[1.45] text-[#dbe4f5]" />
        {item.action === undefined ? null : <ToastAction className={TOAST_ACTION_CLASS} />}
      </div>
      <ToastClose aria-label="Dismiss notification" className={TOAST_CLOSE_CLASS}>
        <CloseIcon className="h-3.5 w-3.5" />
      </ToastClose>
    </Toast>
  );
}

export function AgentUiToastRegion() {
  return (
    <ToastRegion
      align="end"
      aria-label="Agent notifications"
      className="pointer-events-none fixed right-4 bottom-4 z-[70] flex flex-col gap-2"
      data-testid="agent-ui-toast-region"
      expanded
      maxVisible={4}
      side="bottom"
      toaster={agentUiToaster}
    >
      {renderAgentToastItem}
    </ToastRegion>
  );
}
