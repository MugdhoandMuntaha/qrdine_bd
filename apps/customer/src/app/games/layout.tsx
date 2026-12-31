import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '3D Game Arcade',
  description: 'Play interactive 3D mini games on QR Dine while waiting for your meal.',
};

export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
