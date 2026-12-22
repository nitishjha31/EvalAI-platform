import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';

/** Fetch a resource and keep it fresh. Pass `pollMs` to refresh while `shouldPoll(data)` is true. */
export function useApi<T>(path: string | null, opts: { pollMs?: number; shouldPoll?: (data: T) => boolean } = {}) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const pathRef = useRef(path);
  pathRef.current = path;
  const { pollMs, shouldPoll } = opts;
  const shouldPollRef = useRef(shouldPoll);
  shouldPollRef.current = shouldPoll;

  const load = useCallback(async (silent = false) => {
    const p = pathRef.current;
    if (!p) return;
    if (!silent) setLoading(true);
    try {
      const res = await api<T>(p);
      if (pathRef.current === p) {
        setData(res);
        setError(null);
      }
    } catch (e) {
      if (pathRef.current === p) setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setData(null);
    if (path) load();
  }, [path, load]);

  useEffect(() => {
    if (!pollMs || !data || !shouldPollRef.current?.(data)) return;
    const t = window.setTimeout(() => load(true), pollMs);
    return () => window.clearTimeout(t);
  }, [data, pollMs, load]);

  return { data, error, loading, reload: load, setData };
}
