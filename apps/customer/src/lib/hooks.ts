'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Pure debounce helper with cancel support.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function debounce<T extends (...args: any[]) => void>(
  fn: T,
  delayMs: number
): ((...args: Parameters<T>) => void) & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const debounced = (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, delayMs);
  };
  debounced.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return debounced;
}

/**
 * Pure throttle helper (leading + trailing) with cancel support.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function throttle<T extends (...args: any[]) => void>(
  fn: T,
  intervalMs: number
): ((...args: Parameters<T>) => void) & { cancel: () => void } {
  let lastRun = 0;
  let trailingTimer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Parameters<T> | null = null;

  const throttled = (...args: Parameters<T>) => {
    const now = Date.now();
    const remaining = intervalMs - (now - lastRun);
    lastArgs = args;

    if (remaining <= 0) {
      if (trailingTimer) {
        clearTimeout(trailingTimer);
        trailingTimer = null;
      }
      lastRun = now;
      fn(...args);
    } else if (!trailingTimer) {
      trailingTimer = setTimeout(() => {
        trailingTimer = null;
        lastRun = Date.now();
        if (lastArgs) fn(...lastArgs);
      }, remaining);
    }
  };

  throttled.cancel = () => {
    if (trailingTimer) {
      clearTimeout(trailingTimer);
      trailingTimer = null;
    }
    lastArgs = null;
  };

  return throttled;
}

/**
 * Debounces a rapidly changing value (e.g. search input, filter query).
 */
export function useDebounce<T>(value: T, delayMs = 280): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debouncedValue;
}

/**
 * Returns a throttled version of a callback that fires at most once per `intervalMs`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useThrottle<T extends (...args: any[]) => void>(
  callback: T,
  intervalMs = 300
): (...args: Parameters<T>) => void {
  const cbRef = useRef(callback);
  cbRef.current = callback;

  const throttledRef = useRef<((...args: Parameters<T>) => void) & { cancel: () => void } | null>(null);

  if (!throttledRef.current) {
    throttledRef.current = throttle((...args: Parameters<T>) => {
      cbRef.current(...args);
    }, intervalMs);
  }

  useEffect(() => {
    return () => {
      throttledRef.current?.cancel();
    };
  }, []);

  return useCallback((...args: Parameters<T>) => {
    throttledRef.current?.(...args);
  }, []);
}

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Autosaves form/draft data to localStorage (and optionally a remote save function)
 * after `delayMs` of inactivity.
 */
export function useAutosave<T>({
  storageKey,
  data,
  enabled = true,
  delayMs = 800,
  onSaveRemote,
}: {
  storageKey: string;
  data: T;
  enabled?: boolean;
  delayMs?: number;
  onSaveRemote?: (value: T) => Promise<void>;
}) {
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const firstRender = useRef(true);
  const onSaveRemoteRef = useRef(onSaveRemote);
  onSaveRemoteRef.current = onSaveRemote;

  const serialized = JSON.stringify(data);

  useEffect(() => {
    if (!enabled) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }

    setStatus('saving');
    const timer = setTimeout(async () => {
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(storageKey, serialized);
        }
        if (onSaveRemoteRef.current) {
          await onSaveRemoteRef.current(JSON.parse(serialized) as T);
        }
        setLastSavedAt(new Date());
        setStatus('saved');
      } catch {
        setStatus('error');
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [storageKey, serialized, enabled, delayMs]);

  const readDraft = useCallback((): T | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }, [storageKey]);

  const clearDraft = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(storageKey);
      setStatus('idle');
    } catch {
      // ignore
    }
  }, [storageKey]);

  return { status, lastSavedAt, readDraft, clearDraft };
}
