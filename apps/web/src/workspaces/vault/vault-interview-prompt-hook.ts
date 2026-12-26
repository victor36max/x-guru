import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { buildLifeInterviewContextPrompt } from "../../lib";

function ignoreError(): null {
  return null;
}

export function useLifePromptCopier() {
  const [promptText, setPromptText] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const promptMutation = useMutation({
    mutationFn: buildLifeInterviewContextPrompt,
    onSuccess: (pack) => {
      const combined = `${pack.systemPrompt}\n\n${pack.userPrompt}`;
      setPromptText(combined);
      if (typeof navigator !== "undefined" && navigator.clipboard !== undefined) {
        void navigator.clipboard.writeText(combined).catch(ignoreError);
      }
      setCopyFeedback("Context-injected anti-sycophancy interview prompt ready & copied.");
    },
    onError: () => {
      setCopyFeedback("Could not generate prompt pack.");
    },
  });
  const onGeneratePrompt = useCallback(
    (starterQuestionIndex: number, sourceLanguage: string) => {
      promptMutation.mutate({ starterQuestionIndex, sourceLanguage });
    },
    [promptMutation],
  );
  return { promptText, copyFeedback, isPending: promptMutation.isPending, onGeneratePrompt };
}
