import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type SyntheticEvent, useCallback, useMemo, useState } from "react";
import {
  type StoryDto,
  type TopicPillarDto,
  createStory,
  deleteStory,
  queryKeys,
  updateStory,
} from "../../lib";

const UNASSIGNED = "__none__";

function useStoryFormFields() {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [topicPillarId, setTopicPillarId] = useState(UNASSIGNED);
  const [rawNote, setRawNote] = useState("");
  const [sharpDetail, setSharpDetail] = useState("");
  const [onlyIKnowFact, setOnlyIKnowFact] = useState("");

  const resetForm = useCallback(() => {
    setEditingId(null);
    setTitle("");
    setTopicPillarId(UNASSIGNED);
    setRawNote("");
    setSharpDetail("");
    setOnlyIKnowFact("");
  }, []);

  const populateFromStory = useCallback((story: StoryDto) => {
    setEditingId(story.id);
    setTitle(story.title);
    setTopicPillarId(story.topicPillarId ?? UNASSIGNED);
    setRawNote(story.rawNote);
    setSharpDetail(story.sharpDetail);
    setOnlyIKnowFact(story.onlyIKnowFact);
  }, []);

  const onTopicChange = useCallback((next: string | null) => {
    if (next !== null) setTopicPillarId(next);
  }, []);

  return {
    editingId,
    title,
    setTitle,
    topicPillarId,
    onTopicChange,
    rawNote,
    setRawNote,
    sharpDetail,
    setSharpDetail,
    onlyIKnowFact,
    setOnlyIKnowFact,
    resetForm,
    populateFromStory,
  };
}

function useStoryMutations(
  fields: ReturnType<typeof useStoryFormFields>,
  onStatus: (msg: string) => void,
  onError: (msg: string) => void,
) {
  const queryClient = useQueryClient();
  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        topicPillarId: fields.topicPillarId === UNASSIGNED ? null : fields.topicPillarId,
        title: fields.title.trim(),
        rawNote:
          fields.rawNote.trim().length > 0 ? fields.rawNote.trim() : fields.sharpDetail.trim(),
        sharpDetail: fields.sharpDetail.trim(),
        onlyIKnowFact: fields.onlyIKnowFact.trim(),
      };
      return fields.editingId === null
        ? createStory(payload)
        : updateStory(fields.editingId, payload);
    },
    onSuccess: (res) => {
      onStatus(
        fields.editingId === null
          ? `Added "${res.story.title}" to Story Bank.`
          : `Updated "${res.story.title}".`,
      );
      fields.resetForm();
      void queryClient.invalidateQueries({ queryKey: queryKeys.stories });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not save story card.");
    },
  });
  const deleteMutation = useMutation({
    mutationFn: deleteStory,
    onSuccess: () => {
      onStatus("Story card removed.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.stories });
    },
    onError: (err) => {
      onError(err instanceof Error ? err.message : "Could not delete story.");
    },
  });
  return { saveMutation, deleteMutation };
}

function isStoryFormValid(fields: ReturnType<typeof useStoryFormFields>): boolean {
  return (
    fields.title.trim().length > 0 &&
    fields.sharpDetail.trim().length > 0 &&
    fields.onlyIKnowFact.trim().length > 0
  );
}

function toTopicSelectItems(topics: readonly TopicPillarDto[]) {
  return [
    { value: UNASSIGNED, label: "Unassigned pillar" },
    ...topics.map((t) => ({ value: t.id, label: `Slot ${String(t.slot)}: ${t.label}` })),
  ];
}

export function useStoryBankForm(topics: readonly TopicPillarDto[]) {
  const fields = useStoryFormFields();
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const onStatus = useCallback((msg: string) => {
    setSavedMessage(msg);
    setErrorMessage(null);
  }, []);
  const { saveMutation, deleteMutation } = useStoryMutations(fields, onStatus, setErrorMessage);
  const startEditing = useCallback(
    (story: StoryDto) => {
      fields.populateFromStory(story);
      setSavedMessage(null);
      setErrorMessage(null);
    },
    [fields],
  );
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!isStoryFormValid(fields)) {
        setErrorMessage("Title, concrete detail, and only-I-know fact are required.");
        return;
      }
      saveMutation.mutate();
    },
    [fields, saveMutation],
  );
  const onDelete = useCallback(
    (id: string) => {
      deleteMutation.mutate(id);
    },
    [deleteMutation],
  );
  const topicItems = useMemo(() => toTopicSelectItems(topics), [topics]);
  return {
    ...fields,
    topicItems,
    savedMessage,
    errorMessage,
    isPending: saveMutation.isPending,
    isDeleting: deleteMutation.isPending,
    startEditing,
    onSubmit,
    onDelete,
  };
}
