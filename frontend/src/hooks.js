import { useCallback, useEffect, useRef, useState } from 'react';

export function useResource(loader, key, { labId, interval } = {}) {
  const current = useRef(loader);
  current.current = loader;
  const generation = useRef(0);
  const [value, setValue] = useState({ data: null, error: null, loading: true });

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try {
      const data = await current.current();
      if (request === generation.current) setValue({ data, error: null, loading: false });
    } catch (error) {
      if (request === generation.current) setValue((old) => ({ data: old.data, error, loading: false }));
    }
  }, [key]);

  useEffect(() => {
    setValue({ data: null, error: null, loading: true });
    void refresh();
    const stream = labId ? new EventSource('/api/v1/events?labId=' + encodeURIComponent(labId)) : null;
    const timer = interval ? setInterval(refresh, interval) : null;
    stream?.addEventListener('progress.updated', refresh);
    stream?.addEventListener('access.revoked', refresh);
    if (stream) stream.onopen = refresh;
    return () => {
      generation.current += 1;
      stream?.close();
      clearInterval(timer);
    };
  }, [refresh, labId, interval]);

  return { ...value, refresh };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const running = useRef(false);
  async function run(action) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (failure) {
      setError(failure);
      return undefined;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}
