'use client';

import React, { useEffect, useState } from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';

export type ThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'qrdine-theme';

/**
 * Inline script run in <head> before first paint to prevent theme flash.
 * Reads localStorage('qrdine-theme'): 'light' | 'dark' | 'system' (default).
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${STORAGE_KEY}');if(t==='light'||t==='dark'){document.documentElement.setAttribute('data-theme',t);document.documentElement.style.colorScheme=t;}else{document.documentElement.removeAttribute('data-theme');document.documentElement.style.colorScheme='light dark';}}catch(e){}})();`;

function applyTheme(pref: ThemePreference) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (pref === 'light' || pref === 'dark') {
    root.setAttribute('data-theme', pref);
    root.style.colorScheme = pref;
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // Ignore storage errors
    }
  } else {
    root.removeAttribute('data-theme');
    root.style.colorScheme = 'light dark';
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

const OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { value: 'light', label: 'Light Mode', icon: Sun },
  { value: 'dark', label: 'Dark Mode', icon: Moon },
  { value: 'system', label: 'System Appearance', icon: Monitor },
];

export function ThemeSwitcher({ showLabels = false }: { showLabels?: boolean }) {
  const [theme, setTheme] = useState<ThemePreference>('system');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        setTheme(saved);
      } else {
        setTheme('system');
      }
    } catch {
      setTheme('system');
    }
  }, []);

  function select(next: ThemePreference) {
    setTheme(next);
    applyTheme(next);
  }

  return (
    <div
      role="group"
      aria-label="Appearance"
      className="apple-segmented shrink-0"
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = mounted && theme === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.label}
            aria-label={opt.label}
            aria-pressed={active}
            onClick={() => select(opt.value)}
            className={`apple-segmented-btn ${showLabels ? '!px-2.5' : '!min-w-[30px] !px-2'}`}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
            {showLabels && <span className="capitalize">{opt.value === 'system' ? 'Auto' : opt.value}</span>}
          </button>
        );
      })}
    </div>
  );
}
