import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Anton, Plus_Jakarta_Sans } from 'next/font/google';
import { DialogScrollLock } from '@qrdine/ui/DialogScrollLock';
import { CustomerAppShell } from '@/components/CustomerAppShell';
import './globals.css';

const anton = Anton({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  weight: ['400', '500', '600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'QR Dine — Scan, Order & Enjoy',
  description:
    'Mobile QR ordering: scan your table code, discover signature dishes, customize, and track live.',
};

const THEME_INIT_SCRIPT = `(function(){try{var valid={food_pop_maroon:1,fresh_market_green:1,crispy_flame_cream:1};var t=new URLSearchParams(window.location.search).get('theme');if(!t||!valid[t]){t=localStorage.getItem('qrdine_active_theme');}if(!t||!valid[t]){var last=JSON.parse(localStorage.getItem('qrdine_last_restaurant')||'null');t=last&&last.themePreset;}if(!t||!valid[t]){t='food_pop_maroon';}document.documentElement.dataset.customerTheme=t;}catch(e){document.documentElement.dataset.customerTheme='food_pop_maroon';}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${anton.variable} ${plusJakarta.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="ct-body min-h-screen antialiased">
        <DialogScrollLock />
        <Suspense fallback={<div className="min-h-screen">{children}</div>}>
          <CustomerAppShell>{children}</CustomerAppShell>
        </Suspense>
      </body>
    </html>
  );
}
