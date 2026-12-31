import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'My Orders & Account',
  description: 'View your QR Dine orders, reservations, loyalty points, vouchers, and profile settings.',
};

export default function CustomerOrdersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
