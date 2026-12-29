import type { Metadata } from 'next';
import { THEME_INIT_SCRIPT } from '@qrdine/ui/ThemeSwitcher';
import { LiquidGlassRefraction } from '@qrdine/ui/LiquidGlassRefraction';
import { DialogScrollLock } from '@qrdine/ui/DialogScrollLock';
import './globals.css';

export const metadata: Metadata = {
  title: 'QR Dine — Kitchen Display System',
  description: 'Real-time kitchen queue, station filtering, prep status, and customer pings.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen text-[var(--label)] antialiased">
        <DialogScrollLock />
        <LiquidGlassRefraction />
        {children}
      </body>
    </html>
  );
}
