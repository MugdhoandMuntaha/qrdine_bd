import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { THEME_INIT_SCRIPT } from '@qrdine/ui/ThemeSwitcher';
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

export const metadata: Metadata = {
  title: 'QR Dine — Staff POS & Waiter Floor',
  description: 'Front-of-house live orders, waiter service calls, staff POS, table QR codes, and cash closing.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-shell="helmora"
      className={`${geist.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <DialogScrollLock />
        {children}
      </body>
    </html>
  );
}
