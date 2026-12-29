'use client';

import { useEffect } from 'react';

function hasVisibleModalDialog(): boolean {
  const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
  for (let i = 0; i < dialogs.length; i += 1) {
    const el = dialogs[i];
    if (el.getClientRects().length === 0) continue;
    const style = window.getComputedStyle(el);
    if (style.display !== 'none' && style.visibility !== 'hidden') {
      return true;
    }
  }
  return false;
}

type SavedStyles = {
  htmlOverflow: string;
  htmlOverscrollBehavior: string;
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  bodyPaddingRight: string;
  scrollY: number;
};

/**
 * Global scroll-lock guard for all modal dialogs, bottom sheets, and slide-over drawers
 * marked with `role="dialog" aria-modal="true"`.
 *
 * Uses `position: fixed` on `body` with exact scroll restoration so background scrolling
 * is blocked on both desktop (wheel/trackpad/scrollbar) and mobile (iOS Safari/Android Chrome),
 * with scrollbar-width compensation and safe stacked-modal handling.
 */
export function DialogScrollLock(): null {
  useEffect(() => {
    let locked = false;
    let saved: SavedStyles | null = null;

    const lock = () => {
      if (locked) return;
      const html = document.documentElement;
      const body = document.body;

      const scrollY = window.scrollY || html.scrollTop || 0;
      const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);
      const existingPadRight = parseFloat(window.getComputedStyle(body).paddingRight) || 0;

      saved = {
        htmlOverflow: html.style.overflow,
        htmlOverscrollBehavior: html.style.overscrollBehavior,
        bodyOverflow: body.style.overflow,
        bodyOverscrollBehavior: body.style.overscrollBehavior,
        bodyPosition: body.style.position,
        bodyTop: body.style.top,
        bodyLeft: body.style.left,
        bodyRight: body.style.right,
        bodyWidth: body.style.width,
        bodyPaddingRight: body.style.paddingRight,
        scrollY,
      };

      html.dataset.scrollLocked = 'true';
      html.style.overflow = 'hidden';
      html.style.overscrollBehavior = 'none';

      body.style.overflow = 'hidden';
      body.style.overscrollBehavior = 'none';
      body.style.position = 'fixed';
      body.style.top = `-${scrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
      body.style.width = '100%';
      if (scrollbarWidth > 0) {
        body.style.paddingRight = `${existingPadRight + scrollbarWidth}px`;
      }

      locked = true;
    };

    const unlock = () => {
      if (!locked || !saved) return;
      const html = document.documentElement;
      const body = document.body;
      const prev = saved;

      delete html.dataset.scrollLocked;
      html.style.overflow = prev.htmlOverflow;
      html.style.overscrollBehavior = prev.htmlOverscrollBehavior;

      body.style.overflow = prev.bodyOverflow;
      body.style.overscrollBehavior = prev.bodyOverscrollBehavior;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.left = prev.bodyLeft;
      body.style.right = prev.bodyRight;
      body.style.width = prev.bodyWidth;
      body.style.paddingRight = prev.bodyPaddingRight;

      locked = false;
      saved = null;

      const prevScrollBehavior = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      window.scrollTo(0, prev.scrollY);
      html.style.scrollBehavior = prevScrollBehavior;
    };

    const sync = () => {
      if (hasVisibleModalDialog()) {
        lock();
      } else {
        unlock();
      }
    };

    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal', 'class', 'style', 'hidden'],
    });

    window.addEventListener('resize', sync);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
      unlock();
    };
  }, []);

  return null;
}
