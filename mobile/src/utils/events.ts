/**
 * Tiny change notifier. Repositories call `notifyDataChanged` after writing to
 * SQLite so every mounted `useLiveQuery` re-reads its data.
 */
type Listener = (tables: readonly string[]) => void;

const listeners = new Set<Listener>();

export function subscribeDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyDataChanged(...tables: string[]): void {
  listeners.forEach((l) => {
    try {
      l(tables);
    } catch {
      // A failing listener must never break a write path.
    }
  });
}

