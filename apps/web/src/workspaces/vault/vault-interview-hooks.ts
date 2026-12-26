import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type SyntheticEvent, useCallback, useState } from "react";
import {
  type BilingualCleanResponseDto,
  type InterviewSessionDto,
  appendInterviewTurn,
  cleanBilingualNote,
  completeInterviewSession,
  createInterviewSession,
  createStory,
  queryKeys,
} from "../../lib";
export { useLifePromptCopier } from "./vault-interview-prompt-hook";

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English (rough notes)" },
  { value: "mixed", label: "Bilingual / Mixed brain-dump" },
  { value: "zh", label: "Chinese -> English" },
  { value: "es", label: "Spanish -> English" },
  { value: "ru", label: "Russian -> English" },
];

export const TURN_ROLE_OPTIONS = [
  { value: "creator", label: "Creator answer (rough / bilingual)" },
  { value: "interviewer", label: "Interviewer follow-up question" },
];

function useSessionCreateMutation(
  onSelected: (id: string) => void,
  onSuccessReset: (title: string) => void,
  onErrorMsg: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createInterviewSession,
    onSuccess: (res) => {
      onSuccessReset(res.session.title);
      onSelected(res.session.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.interviews });
    },
    onError: (err) => {
      onErrorMsg(err instanceof Error ? err.message : "Could not create session.");
    },
  });
}

export function useCreateInterviewControls(onSelected: (id: string) => void) {
  const [title, setTitle] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("mixed");
  const [starterIndex, setStarterIndex] = useState("1");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onCreated = useCallback((sessionTitle: string) => {
    setTitle("");
    setErrorMessage(null);
    setStatusMessage(`Started session "${sessionTitle}".`);
  }, []);
  const createMutation = useSessionCreateMutation(onSelected, onCreated, setErrorMessage);
  const onLanguageChange = useCallback((next: string | null) => {
    if (next !== null) setSourceLanguage(next);
  }, []);
  const onStarterChange = useCallback((next: string | null) => {
    if (next !== null) setStarterIndex(next);
  }, []);
  const onSubmitSession = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      const num = Number(starterIndex);
      createMutation.mutate({
        title: title.trim().length > 0 ? title.trim() : `Life Interview · Q${String(num)}`,
        sourceLanguage,
        starterQuestionIndex: Number.isInteger(num) && num >= 1 && num <= 10 ? num : 1,
      });
    },
    [createMutation, sourceLanguage, starterIndex, title],
  );
  return {
    title,
    setTitle,
    sourceLanguage,
    onLanguageChange,
    starterIndex,
    onStarterChange,
    statusMessage,
    errorMessage,
    isPending: createMutation.isPending,
    onSubmitSession,
  };
}

function useTurnAppendAndClean(
  onTurnSaved: () => void,
  onError: (msg: string) => void,
  onCleanPreview: (preview: BilingualCleanResponseDto) => void,
) {
  const queryClient = useQueryClient();
  const cleanMutation = useMutation({
    mutationFn: cleanBilingualNote,
    onSuccess: onCleanPreview,
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not sharpen text.");
    },
  });
  const turnMutation = useMutation({
    mutationFn: (payload: {
      readonly sessionId: string;
      readonly role: "creator" | "interviewer";
      readonly rawText: string;
      readonly sharpenedEnglish?: string;
      readonly languageHint?: string;
    }) => appendInterviewTurn(payload.sessionId, payload),
    onSuccess: () => {
      onTurnSaved();
      void queryClient.invalidateQueries({ queryKey: queryKeys.interviews });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not append turn.");
    },
  });
  return { cleanMutation, turnMutation };
}

function useSessionLifecycleMutations(
  onStatus: (msg: string) => void,
  onError: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  const completeMutation = useMutation({
    mutationFn: completeInterviewSession,
    onSuccess: () => {
      onStatus("Session marked completed.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.interviews });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not complete session.");
    },
  });
  const extractMutation = useMutation({
    mutationFn: createStory,
    onSuccess: (res) => {
      onStatus(`Extracted "${res.story.title}" into Personal Story Bank.`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.stories });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not extract story.");
    },
  });
  return { completeMutation, extractMutation };
}

function useTurnSubmitHandlers(
  session: InterviewSessionDto | undefined,
  role: "creator" | "interviewer",
  rawText: string,
  cleanText: string | undefined,
  m: ReturnType<typeof useTurnAppendAndClean>,
  setErrorMessage: (msg: string) => void,
) {
  const onSharpen = useCallback(() => {
    if (rawText.trim().length === 0) {
      setErrorMessage("Write your rough or bilingual answer before sharpening.");
      return;
    }
    m.cleanMutation.mutate({
      rawText: rawText.trim(),
      sourceLanguage: session?.sourceLanguage ?? "mixed",
    });
  }, [m.cleanMutation, rawText, session?.sourceLanguage, setErrorMessage]);
  const onSubmitTurn = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (session === undefined || rawText.trim().length === 0) {
        setErrorMessage("Enter a question or answer before adding a turn.");
        return;
      }
      m.turnMutation.mutate({
        sessionId: session.id,
        role,
        rawText: rawText.trim(),
        sharpenedEnglish: cleanText,
        languageHint: session.sourceLanguage,
      });
    },
    [cleanText, m.turnMutation, rawText, role, session, setErrorMessage],
  );
  return { onSharpen, onSubmitTurn };
}

function buildStoryPayloadFromTurn(
  sessionId: string | null,
  turnText: string,
  sharpened: string | undefined,
) {
  const detail = (sharpened ?? turnText).trim();
  const heading =
    detail
      .split(/[.!?\n]/u)[0]
      ?.trim()
      .slice(0, 72) ?? "Interview story";
  return {
    interviewSessionId: sessionId,
    title: heading.length > 0 ? heading : "Interview story",
    rawNote: turnText,
    sharpDetail: detail,
    onlyIKnowFact: detail,
  };
}

function useInterviewTurnFields() {
  const [role, setRole] = useState<"creator" | "interviewer">("creator");
  const [rawText, setRawText] = useState("");
  const [cleanPreview, setCleanPreview] = useState<BilingualCleanResponseDto | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onTurnSaved = useCallback(() => {
    setRawText("");
    setCleanPreview(null);
    setErrorMessage(null);
    setStatusMessage("Turn appended to interview transcript.");
  }, []);
  const onStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    setErrorMessage(null);
  }, []);
  const onClean = useCallback((res: BilingualCleanResponseDto) => {
    setCleanPreview(res);
    setErrorMessage(null);
  }, []);
  const onRoleChange = useCallback((next: string | null) => {
    if (next === "creator" || next === "interviewer") setRole(next);
  }, []);
  return {
    role,
    onRoleChange,
    rawText,
    setRawText,
    cleanPreview,
    statusMessage,
    errorMessage,
    setErrorMessage,
    onTurnSaved,
    onStatus,
    onClean,
  };
}

export function useInterviewTurnControls(session: InterviewSessionDto | undefined) {
  const f = useInterviewTurnFields();
  const appendM = useTurnAppendAndClean(f.onTurnSaved, f.setErrorMessage, f.onClean);
  const lifeM = useSessionLifecycleMutations(f.onStatus, f.setErrorMessage);
  const submitHandlers = useTurnSubmitHandlers(
    session,
    f.role,
    f.rawText,
    f.cleanPreview?.cleanedText,
    appendM,
    f.setErrorMessage,
  );
  const onComplete = useCallback(() => {
    if (session !== undefined) lifeM.completeMutation.mutate(session.id);
  }, [lifeM.completeMutation, session]);
  const onExtractTurn = useCallback(
    (turnText: string, sharpened: string | undefined) => {
      lifeM.extractMutation.mutate(
        buildStoryPayloadFromTurn(session?.id ?? null, turnText, sharpened),
      );
    },
    [lifeM.extractMutation, session?.id],
  );
  return {
    role: f.role,
    onRoleChange: f.onRoleChange,
    rawText: f.rawText,
    setRawText: f.setRawText,
    cleanPreview: f.cleanPreview,
    statusMessage: f.statusMessage,
    errorMessage: f.errorMessage,
    isCleaning: appendM.cleanMutation.isPending,
    isSavingTurn: appendM.turnMutation.isPending,
    isCompleting: lifeM.completeMutation.isPending,
    isExtracting: lifeM.extractMutation.isPending,
    ...submitHandlers,
    onComplete,
    onExtractTurn,
  };
}
