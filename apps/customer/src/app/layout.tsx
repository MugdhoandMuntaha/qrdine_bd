import type { Metadata } from 'next';
import { THEME_INIT_SCRIPT } from '@qrdine/ui/ThemeSwitcher';
import { LiquidGlassRefraction } from '@qrdine/ui/LiquidGlassRefraction';
import './globals.css';

export const metadata: Metadata = {
  title: 'QR Dine — Customer Menu & Ordering',
  description: 'Scan QR codes, browse menus, place orders, and track preparation live.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen text-[var(--label)] antialiased">
        <LiquidGlassRefraction />
        {children}
      </body>
    </html>
  );
}
