import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'QR Dine API Gateway',
  description: 'Central API, database, authentication, and realtime SSE backend for QR Dine monorepo.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF8F5] text-zinc-900 antialiased">{children}</body>
    </html>
  );
}
