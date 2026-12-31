import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Create Account',
  description: 'Create a free QR Dine account to earn loyalty points, save preferences, and track live orders.',
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
