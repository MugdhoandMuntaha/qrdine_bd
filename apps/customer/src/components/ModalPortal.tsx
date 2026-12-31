'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders overlays, food detail sheets, bag/checkout dialogs, and drawers directly
 * into `document.body` so no ancestor overflow/filter/transform can ever clip or
 * push a `position: fixed` popup off-screen.
 */
export function ModalPortal({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
