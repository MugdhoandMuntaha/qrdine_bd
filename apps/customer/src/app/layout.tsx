import type { Metadata } from 'next';
import { Anton, Plus_Jakarta_Sans } from 'next/font/google';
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
  description: 'Bold mobile QR ordering: scan your table code, discover signature dishes, customize, and track live.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${anton.variable} ${plusJakarta.variable}`}>
      <body className="min-h-screen bg-[#6D0D02] text-white antialiased selection:bg-[#FF943B] selection:text-black">
        {children}
      </body>
    </html>
  );
}
