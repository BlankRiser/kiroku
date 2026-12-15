const listeners = new Set<() => void>();

export function subscribeOpenMemoComposer(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitOpenMemoComposer(): void {
  for (const listener of listeners) {
    listener();
  }
}
