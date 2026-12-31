import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Referrals & Rewards',
  description: 'Share your QR Dine referral link, invite friends, and earn bonus loyalty points on every first order.',
};

export default function ReferralsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
