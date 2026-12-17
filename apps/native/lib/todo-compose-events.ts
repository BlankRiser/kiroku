type OpenTodoComposerListener = () => void;

const listeners = new Set<OpenTodoComposerListener>();
let hasPendingOpen = false;

export function subscribeOpenTodoComposer(
  listener: OpenTodoComposerListener
): () => void {
  listeners.add(listener);
  if (hasPendingOpen) {
    hasPendingOpen = false;
    listener();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function emitOpenTodoComposer(): void {
  if (listeners.size === 0) {
    hasPendingOpen = true;
    return;
  }
  hasPendingOpen = false;
  for (const listener of listeners) {
    listener();
  }
}
