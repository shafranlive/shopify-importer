import { useEffect, useRef, useCallback } from 'react';

export function useSSE(jobId, onEvent) {
  const esRef = useRef(null);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!jobId) return;

    const url = `/api/imports/${jobId}/stream`;
    const es = new EventSource(url);
    esRef.current = es;

    const handler = (e) => {
      try {
        const data = JSON.parse(e.data);
        onEventRef.current(e.type, data);
      } catch {}
    };

    es.addEventListener('step', handler);
    es.addEventListener('update', handler);
    es.addEventListener('done', handler);

    es.onerror = () => {
      es.close();
    };

    return () => {
      es.close();
    };
  }, [jobId]);

  const close = useCallback(() => {
    esRef.current?.close();
  }, []);

  return { close };
}

export function useGlobalSSE(onEvent) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    const es = new EventSource('/api/imports/stream/all');

    const handler = (e) => {
      try {
        const data = JSON.parse(e.data);
        onEventRef.current(e.type, data);
      } catch {}
    };

    es.addEventListener('step', handler);
    es.addEventListener('update', handler);
    es.addEventListener('done', handler);

    es.onerror = () => {};

    return () => es.close();
  }, []);
}
