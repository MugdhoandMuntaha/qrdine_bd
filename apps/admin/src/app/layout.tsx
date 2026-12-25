import type { Metadata } from 'next';
import { THEME_INIT_SCRIPT } from '@qrdine/ui/ThemeSwitcher';
import { LiquidGlassRefraction } from '@qrdine/ui/LiquidGlassRefraction';
import './globals.css';

export const metadata: Metadata = {
  title: 'QR Dine — Restaurant Admin',
  description: 'Manage restaurant setup, floor plan, menu, reservations, inventory, analytics, CRM, email, and team.',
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
