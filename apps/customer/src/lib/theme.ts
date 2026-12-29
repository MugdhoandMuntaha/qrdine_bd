'use client';

import { useEffect, useState } from 'react';

export type CustomerThemeKey =
  | 'food_pop_maroon'
  | 'fresh_market_green'
  | 'crispy_flame_cream';

export const ACTIVE_THEME_STORAGE_KEY = 'qrdine_active_theme';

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
}

export function readStoredCustomerTheme(urlOverride?: string | null): CustomerThemeKey {
  if (
    urlOverride === 'fresh_market_green' ||
    urlOverride === 'crispy_flame_cream' ||
    urlOverride === 'food_pop_maroon'
  ) {
    return urlOverride;
  }
  if (typeof window === 'undefined') return 'food_pop_maroon';

  try {
    const sp = new URLSearchParams(window.location.search);
    const qp = sp.get('theme');
    if (
      qp === 'fresh_market_green' ||
      qp === 'crispy_flame_cream' ||
      qp === 'food_pop_maroon'
    ) {
      return qp;
    }
  } catch {
    // ignore
  }

  try {
    const saved = window.localStorage.getItem(ACTIVE_THEME_STORAGE_KEY);
    if (
      saved === 'fresh_market_green' ||
      saved === 'crispy_flame_cream' ||
      saved === 'food_pop_maroon'
    ) {
      return saved;
    }
  } catch {
    // ignore
  }

  try {
    const last = JSON.parse(window.localStorage.getItem('qrdine_last_restaurant') || 'null') as {
      themePreset?: string | null;
    } | null;
    if (
      last?.themePreset === 'fresh_market_green' ||
      last?.themePreset === 'crispy_flame_cream' ||
      last?.themePreset === 'food_pop_maroon'
    ) {
      return last.themePreset;
    }
  } catch {
    // ignore
  }

  return 'food_pop_maroon';
}

export function useCustomerTheme(override?: string | null): CustomerThemeKey {
  const [theme, setTheme] = useState<CustomerThemeKey>(() =>
    override === 'fresh_market_green' ||
    override === 'crispy_flame_cream' ||
    override === 'food_pop_maroon'
      ? override
      : 'food_pop_maroon'
  );

  useEffect(() => {
    const resolved = readStoredCustomerTheme(override);
    setTheme(resolved);
    try {
      document.documentElement.dataset.customerTheme = resolved;
      if (
        override === 'fresh_market_green' ||
        override === 'crispy_flame_cream' ||
        override === 'food_pop_maroon'
      ) {
        window.localStorage.setItem(ACTIVE_THEME_STORAGE_KEY, resolved);
      }
    } catch {
      // ignore
    }
  }, [override]);

  return theme;
}
