import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { AgentTurnContextPayload } from "./agent-types";

export interface AskAgentRequest {
  readonly prompt: string;
  readonly skillId?: string;
  readonly context?: AgentTurnContextPayload;
  readonly autoSend?: boolean;
  readonly sessionTitle?: string;
  readonly newSession?: boolean;
}

export interface QueuedAskAgentRequest extends AskAgentRequest {
  readonly requestId: number;
}

export interface AskAgentContextValue {
  readonly open: boolean;
  readonly setOpen: (nextOpen: boolean) => void;
  readonly openDrawer: () => void;
  readonly closeDrawer: () => void;
  readonly toggleDrawer: () => void;
  readonly askAgent: (request: AskAgentRequest) => void;
  readonly queuedRequest: QueuedAskAgentRequest | null;
  readonly consumeQueuedRequest: (requestId: number) => void;
}

const NOOP = () => {};

const FALLBACK_CONTEXT: AskAgentContextValue = {
  open: false,
  setOpen: NOOP,
  openDrawer: NOOP,
  closeDrawer: NOOP,
  toggleDrawer: NOOP,
  askAgent: NOOP,
  queuedRequest: null,
  consumeQueuedRequest: NOOP,
};

const AskAgentContext = createContext<AskAgentContextValue>(FALLBACK_CONTEXT);

function useDesktopOpenAskAgentBridge(onOpen: () => void) {
  useEffect(() => {
    const subscribe = window.xguruDesktop?.onOpenAskAgent;
    if (typeof subscribe !== "function") {
      return NOOP;
    }
    const unsubscribe = subscribe(() => {
      onOpen();
    });
    return typeof unsubscribe === "function" ? unsubscribe : NOOP;
  }, [onOpen]);
}

function useCmdJShortcut(onToggle: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "j") {
        event.preventDefault();
        onToggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onToggle]);
}

export function AskAgentProvider({ children }: { readonly children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [queuedRequest, setQueuedRequest] = useState<QueuedAskAgentRequest | null>(null);
  const nextRequestIdRef = useRef(0);

  const openDrawer = useCallback(() => {
    setOpen(true);
  }, []);
  const closeDrawer = useCallback(() => {
    setOpen(false);
  }, []);
  const toggleDrawer = useCallback(() => {
    setOpen((prev) => !prev);
  }, []);
  const askAgent = useCallback((request: AskAgentRequest) => {
    nextRequestIdRef.current += 1;
    setQueuedRequest({ ...request, requestId: nextRequestIdRef.current });
    setOpen(true);
  }, []);
  const consumeQueuedRequest = useCallback((requestId: number) => {
    setQueuedRequest((prev) => (prev !== null && prev.requestId === requestId ? null : prev));
  }, []);

  useCmdJShortcut(toggleDrawer);
  useDesktopOpenAskAgentBridge(openDrawer);

  const value = useMemo<AskAgentContextValue>(
    () => ({
      open,
      setOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      askAgent,
      queuedRequest,
      consumeQueuedRequest,
    }),
    [askAgent, closeDrawer, consumeQueuedRequest, open, openDrawer, queuedRequest, toggleDrawer],
  );
  return <AskAgentContext.Provider value={value}>{children}</AskAgentContext.Provider>;
}

export function useAskAgent(): AskAgentContextValue {
  return useContext(AskAgentContext);
}
