export interface ComposerAttachment {
  filename: string;
  id: string;
  mimeType: string;
  url: string;
}

export interface MemoComposerDraft {
  attachments?: ComposerAttachment[];
  content: string;
  isPrivate?: boolean;
  tagId?: string | null;
}

type OpenComposerListener = (draft?: MemoComposerDraft) => void;

const listeners = new Set<OpenComposerListener>();
let pendingDraft: MemoComposerDraft | undefined;
let hasPendingOpen = false;

export function subscribeOpenMemoComposer(
  listener: OpenComposerListener
): () => void {
  listeners.add(listener);
  if (hasPendingOpen) {
    const draftToDeliver = pendingDraft;
    pendingDraft = undefined;
    hasPendingOpen = false;
    listener(draftToDeliver);
  }
  return () => {
    listeners.delete(listener);
  };
}

export function emitOpenMemoComposer(draft?: MemoComposerDraft): void {
  if (listeners.size === 0) {
    pendingDraft = draft;
    hasPendingOpen = true;
    return;
  }
  pendingDraft = undefined;
  hasPendingOpen = false;
  for (const listener of listeners) {
    listener(draft);
  }
}
