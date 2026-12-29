import type { Metadata } from 'next';
import { Geist, Geist_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { THEME_INIT_SCRIPT } from '@qrdine/ui/ThemeSwitcher';
import { LiquidGlassRefraction } from '@qrdine/ui/LiquidGlassRefraction';
import { DialogScrollLock } from '@qrdine/ui/DialogScrollLock';
import './globals.css';

const geist = Geist({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
});

const geistMono = Geist_Mono({
  weight: ['400', '500', '600'],
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
});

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
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} ${plusJakarta.variable}`}
      suppressHydrationWarning
    >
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
