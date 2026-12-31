import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Scan Table QR',
  description: 'Scan the QR code on your restaurant table to open the live menu and start ordering.',
};

export default function ScanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
