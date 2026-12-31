import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your QR Dine account to track orders, redeem rewards, and manage reservations.',
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
