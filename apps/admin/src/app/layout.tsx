import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { THEME_INIT_SCRIPT } from '@qrdine/ui/ThemeSwitcher';
import { LiquidGlassRefraction } from '@qrdine/ui/LiquidGlassRefraction';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'QR Dine — Restaurant Admin',
  description: 'Manage restaurant setup, floor plan, menu, reservations, inventory, analytics, CRM, email, and team.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={plusJakarta.variable} suppressHydrationWarning>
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
