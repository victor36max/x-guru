import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import {
  type AskAgentRequest,
  type InterviewSessionDto,
  completeInterviewSession,
  createStory,
  queryKeys,
  useAskAgent,
} from "../../lib";

export const LANGUAGE_OPTIONS = [
  { value: "mixed", label: "Bilingual / Mixed brain-dump" },
  { value: "en", label: "English (rough notes)" },
  { value: "zh", label: "Chinese -> English" },
  { value: "es", label: "Spanish -> English" },
  { value: "ru", label: "Russian -> English" },
];

function buildStartInterviewRequest(
  starterIndex: string,
  starterQuestions: readonly string[],
  sourceLanguage: string,
  title: string,
): AskAgentRequest {
  const num = Number(starterIndex);
  const validIndex = Number.isInteger(num) && num >= 1 && num <= 10 ? num : 1;
  const questionText = starterQuestions[validIndex - 1] ?? "";
  const sessionTitle =
    title.trim().length > 0 ? title.trim() : `Life Interview · Q${String(validIndex)}`;
  return {
    skillId: "xguru-life-interviewer",
    sessionTitle,
    newSession: true,
    context: {
      workspace: "vault",
      tab: "interview",
      extra: {
        starterQuestionIndex: validIndex,
        starterQuestion: questionText,
        sourceLanguage,
        sessionTitle,
      },
    },
    prompt: [
      `Start a Ch 6 Life Interview ("${sessionTitle}") in ${sourceLanguage} mode.`,
      `Starter Q${String(validIndex)}: "${questionText}"`,
      "Follow Ch 6 anti-sycophancy rules strictly: ask 1 sharp, blunt question at a time, zero compliments, log turns with xguru_interview, and when concrete stories emerge save them to Story Bank via xguru_stories and highlight them with xguru_ui_focus_item.",
    ].join("\n"),
  };
}

function buildContinueInterviewRequest(session: InterviewSessionDto): AskAgentRequest {
  return {
    skillId: "xguru-life-interviewer",
    sessionTitle: `Continue: ${session.title}`,
    context: {
      workspace: "vault",
      tab: "interview",
      extra: {
        interviewSessionId: session.id,
        turnCount: session.turnsJson.length,
        sourceLanguage: session.sourceLanguage,
      },
    },
    prompt: [
      `Continue my saved Ch 6 Life Interview session "${session.title}" (ID: ${session.id}).`,
      "Read the existing turns with xguru_interview, ask 1 sharper anti-sycophancy follow-up question at a time (zero compliments), log new turns via xguru_interview, and save concrete stories into Story Bank via xguru_stories + xguru_ui_focus_item.",
    ].join("\n"),
  };
}

function buildExtractStoriesRequest(session: InterviewSessionDto): AskAgentRequest {
  return {
    skillId: "xguru-life-interviewer",
    sessionTitle: `Extract Stories: ${session.title}`,
    context: {
      workspace: "vault",
      tab: "interview",
      extra: { interviewSessionId: session.id, turnCount: session.turnsJson.length },
    },
    prompt: [
      `Review my Life Interview session "${session.title}" (ID: ${session.id}) and extract every concrete lived story with exact numbers, dates, or 'only-I-know' details.`,
      "Save each distilled story into my Personal Story Bank using xguru_stories and highlight the strongest one using xguru_ui_focus_item.",
    ].join("\n"),
  };
}

export function useStartAgentInterview(starterQuestions: readonly string[]) {
  const { askAgent } = useAskAgent();
  const [title, setTitle] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("mixed");
  const [starterIndex, setStarterIndex] = useState("1");

  const onLanguageChange = useCallback((next: string | null) => {
    if (next !== null) setSourceLanguage(next);
  }, []);
  const onStarterChange = useCallback((next: string | null) => {
    if (next !== null) setStarterIndex(next);
  }, []);
  const onStartWithAgent = useCallback(() => {
    askAgent(buildStartInterviewRequest(starterIndex, starterQuestions, sourceLanguage, title));
  }, [askAgent, sourceLanguage, starterIndex, starterQuestions, title]);

  return {
    title,
    setTitle,
    sourceLanguage,
    onLanguageChange,
    starterIndex,
    onStarterChange,
    onStartWithAgent,
  };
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

function useArchiveMutations(onStatus: (msg: string) => void, onError: (msg: string) => void) {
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

export function useInterviewArchiveControls(session: InterviewSessionDto | undefined) {
  const { askAgent } = useAskAgent();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    setErrorMessage(null);
  }, []);
  const { completeMutation, extractMutation } = useArchiveMutations(onStatus, setErrorMessage);

  const onComplete = useCallback(() => {
    if (session !== undefined) completeMutation.mutate(session.id);
  }, [completeMutation, session]);
  const onExtractTurn = useCallback(
    (turnText: string, sharpened: string | undefined) => {
      extractMutation.mutate(buildStoryPayloadFromTurn(session?.id ?? null, turnText, sharpened));
    },
    [extractMutation, session?.id],
  );
  const onContinueWithAgent = useCallback(() => {
    if (session !== undefined) askAgent(buildContinueInterviewRequest(session));
  }, [askAgent, session]);
  const onExtractStoriesWithAgent = useCallback(() => {
    if (session !== undefined) askAgent(buildExtractStoriesRequest(session));
  }, [askAgent, session]);

  return {
    statusMessage,
    errorMessage,
    isCompleting: completeMutation.isPending,
    isExtracting: extractMutation.isPending,
    onComplete,
    onExtractTurn,
    onContinueWithAgent,
    onExtractStoriesWithAgent,
  };
}
