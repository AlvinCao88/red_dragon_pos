import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { api, errorCode } from './api';

export const useWide = () => useWindowDimensions().width >= 900;

/** Loads `path` now and every few seconds, keeping the last data while offline. */
export function usePolling<T>(path: string, milliseconds: number) {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    // Ignore a slow reply if a newer request has started since.
    const request = ++latest.current;
    try {
      const result = await api<T>('GET', path);
      if (request !== latest.current) return;
      setData(result);
      setProblem(null);
    } catch (error) {
      if (request === latest.current) setProblem(errorCode(error));
    }
  }, [path]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await refresh();
      if (!stopped) timer = setTimeout(loop, milliseconds);
    };
    void loop();
    return () => {
      stopped = true;
      latest.current++;
      clearTimeout(timer);
    };
  }, [refresh, milliseconds]);

  /** Shows the result of an action at once, discarding any older reply still on its way. */
  const update = (change: (data: T) => T) => {
    latest.current++;
    setData((current) => current && change(current));
  };

  return { data, problem, refresh, update };
}

/** Runs one action at a time, so a double tap cannot submit twice. */
export function useAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(errorCode(error));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, problem, run, clearProblem: () => setProblem(null) };
}
