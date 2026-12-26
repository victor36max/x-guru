import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { buildLifeInterviewContextPrompt, copyToClipboard } from "../../lib";

export function useLifePromptCopier() {
  const [promptText, setPromptText] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const promptMutation = useMutation({
    mutationFn: buildLifeInterviewContextPrompt,
    onSuccess: (pack) => {
      const combined = `${pack.systemPrompt}\n\n${pack.userPrompt}`;
      setPromptText(combined);
      void copyToClipboard(combined);
      setCopyError(null);
      setCopyFeedback("Context-injected anti-sycophancy interview prompt ready & copied.");
    },
    onError: () => {
      setCopyFeedback(null);
      setCopyError("Could not generate prompt pack.");
    },
  });
  const onGeneratePrompt = useCallback(
    (starterQuestionIndex: number, sourceLanguage: string) => {
      promptMutation.mutate({ starterQuestionIndex, sourceLanguage });
    },
    [promptMutation],
  );
  return {
    promptText,
    copyFeedback,
    copyError,
    isPending: promptMutation.isPending,
    onGeneratePrompt,
  };
}
