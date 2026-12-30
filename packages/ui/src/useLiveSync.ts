'use client';

import { useEffect, useRef } from 'react';

export function shouldPollNow(enabled: boolean, hidden: boolean, inFlight: boolean): boolean {
  return enabled && !hidden && !inFlight;
}

export function notifyLiveSync(channelName = 'qrdine-live-sync', topic = 'refresh'): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(channelName);
    ch.postMessage({ topic, at: Date.now() });
    ch.close();
  } catch {
    // BroadcastChannel unavailable or blocked
  }
}

export interface UseLiveSyncOptions {
  onSync: () => void | Promise<unknown>;
  intervalMs?: number;
  sseUrl?: string;
  sseEvent?: string;
  onSseMessage?: (event: MessageEvent) => void;
  onSseStatusChange?: (connected: boolean) => void;
  channelName?: string;
  enabled?: boolean;
  syncOnFocus?: boolean;
}

export function useLiveSync({
  onSync,
  intervalMs = 4000,
  sseUrl,
  sseEvent = 'message',
  onSseMessage,
  onSseStatusChange,
  channelName = 'qrdine-live-sync',
  enabled = true,
  syncOnFocus = true,
}: UseLiveSyncOptions): void {
  const onSyncRef = useRef(onSync);
  const onSseMessageRef = useRef(onSseMessage);
  const onSseStatusRef = useRef(onSseStatusChange);
  const inFlightRef = useRef(false);
  const pendingRef = useRef(false);

  onSyncRef.current = onSync;
  onSseMessageRef.current = onSseMessage;
  onSseStatusRef.current = onSseStatusChange;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let disposed = false;

    const triggerSync = (force = false) => {
      if (disposed) return;
      if (inFlightRef.current) {
        if (force) pendingRef.current = true;
        return;
      }
      if (!force && document.visibilityState === 'hidden') return;

      inFlightRef.current = true;
      let result: void | Promise<unknown>;
      try {
        result = onSyncRef.current();
      } catch {
        inFlightRef.current = false;
        return;
      }

      Promise.resolve(result)
        .catch(() => {})
        .finally(() => {
          inFlightRef.current = false;
          if (!disposed && pendingRef.current) {
            pendingRef.current = false;
            triggerSync(false);
          }
        });
    };

    const intervalId =
      intervalMs > 0
        ? window.setInterval(() => {
            if (shouldPollNow(true, document.visibilityState === 'hidden', inFlightRef.current)) {
              triggerSync(false);
            }
          }, intervalMs)
        : null;

    const handleVisible = () => {
      if (document.visibilityState === 'visible') triggerSync(true);
    };
    const handleFocus = () => triggerSync(true);
    const handleOnline = () => triggerSync(true);

    if (syncOnFocus) {
      document.addEventListener('visibilitychange', handleVisible);
      window.addEventListener('focus', handleFocus);
      window.addEventListener('online', handleOnline);
    }

    let es: EventSource | null = null;
    if (sseUrl && typeof EventSource !== 'undefined') {
      try {
        es = new EventSource(sseUrl);
        es.addEventListener('connected', () => {
          onSseStatusRef.current?.(true);
        });
        es.addEventListener(sseEvent, (evt) => {
          onSseMessageRef.current?.(evt as MessageEvent);
          triggerSync(true);
        });
        es.onerror = () => {
          onSseStatusRef.current?.(false);
        };
      } catch {
        onSseStatusRef.current?.(false);
      }
    }

    let bc: BroadcastChannel | null = null;
    if (channelName && typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(channelName);
        bc.onmessage = () => triggerSync(true);
      } catch {
        bc = null;
      }
    }

    return () => {
      disposed = true;
      if (intervalId !== null) window.clearInterval(intervalId);
      if (syncOnFocus) {
        document.removeEventListener('visibilitychange', handleVisible);
        window.removeEventListener('focus', handleFocus);
        window.removeEventListener('online', handleOnline);
      }
      if (es) es.close();
      if (bc) bc.close();
    };
  }, [enabled, intervalMs, sseUrl, sseEvent, channelName, syncOnFocus]);
}
