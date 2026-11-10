import { useCallback, useEffect, useState } from 'react';
import { subscribeDataChanged } from '../utils/events';

/**
 * Custom hook that runs an async SQLite query and automatically re-runs it
 * whenever any of the watched tables (`depsTables`) or React dependencies change.
 */
export function useLiveQuery<T>(
  queryFn: () => Promise<T>,
  deps: readonly unknown[],
  initialValue: T,
  watchedTables?: readonly string[],
): { data: T; loading: boolean; error: string | null; reload: () => Promise<void> } {
  const [data, setData] = useState<T>(initialValue);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => {
    try {
      const res = await queryFn();
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data.');
    } finally {
      setLoading(false);
    }
  }, deps);

  useEffect(() => {
    setLoading(true);
    void run();
  }, [run]);

  useEffect(() => {
    return subscribeDataChanged((changed) => {
      if (!watchedTables || watchedTables.some((t) => changed.includes(t))) {
        void run();
      }
    });
  }, [run, watchedTables]);

  return { data, loading, error, reload: run };
}

