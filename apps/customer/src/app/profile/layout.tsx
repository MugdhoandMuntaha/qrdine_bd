import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Profile & Account',
  description: 'Manage your QR Dine profile, loyalty rewards, table bookings, and account security.',
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
