'use client';

import { useEffect, useState } from 'react';

export type CustomerThemeKey =
  | 'food_pop_maroon'
  | 'fresh_market_green'
  | 'crispy_flame_cream';

export const ACTIVE_THEME_STORAGE_KEY = 'qrdine_active_theme';
export const THEME_CHANGE_EVENT = 'qrdine-theme-changed';

function isValidTheme(val?: string | null): val is CustomerThemeKey {
  return (
    val === 'fresh_market_green' ||
    val === 'crispy_flame_cream' ||
    val === 'food_pop_maroon'
  );
}

export function normalizeCustomerTheme(raw?: string | null): CustomerThemeKey {
  if (raw === 'fresh_market_green') return 'fresh_market_green';
  if (raw === 'crispy_flame_cream') return 'crispy_flame_cream';
  return 'food_pop_maroon';
}

export function rememberCustomerTheme(theme: CustomerThemeKey): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage failures
  }
  try {
    document.documentElement.dataset.customerTheme = theme;
  } catch {
    // ignore DOM failures
  }
  try {
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: theme }));
  } catch {
    // ignore event dispatch failures
  }
}

export function readStoredCustomerTheme(urlOverride?: string | null): CustomerThemeKey {
  if (isValidTheme(urlOverride)) {
    return urlOverride;
  }
  if (typeof window === 'undefined') return 'food_pop_maroon';

  try {
    const sp = new URLSearchParams(window.location.search);
    const qp = sp.get('theme');
    if (isValidTheme(qp)) return qp;
  } catch {
    // ignore
  }

  try {
    const saved = window.localStorage.getItem(ACTIVE_THEME_STORAGE_KEY);
    if (isValidTheme(saved)) return saved;
  } catch {
    // ignore
  }

  try {
    const domTheme = document.documentElement.dataset.customerTheme;
    if (isValidTheme(domTheme)) return domTheme;
  } catch {
    // ignore
  }

  try {
    const last = JSON.parse(window.localStorage.getItem('qrdine_last_restaurant') || 'null') as {
      themePreset?: string | null;
    } | null;
    if (isValidTheme(last?.themePreset)) return last.themePreset;
  } catch {
    // ignore
  }

  return 'food_pop_maroon';
}

export function useCustomerTheme(override?: string | null): CustomerThemeKey {
  const [theme, setTheme] = useState<CustomerThemeKey>(() =>
    isValidTheme(override) ? override : 'food_pop_maroon'
  );

  useEffect(() => {
    const sync = () => {
      const resolved = readStoredCustomerTheme(override);
      setTheme(resolved);
      try {
        document.documentElement.dataset.customerTheme = resolved;
      } catch {
        // ignore DOM failures
      }
    };

    sync();

    const onThemeEvent = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (!isValidTheme(override) && isValidTheme(detail)) {
        setTheme(detail);
      } else {
        sync();
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVE_THEME_STORAGE_KEY || e.key === 'qrdine_last_restaurant') {
        sync();
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, onThemeEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, [override]);

  return theme;
}
