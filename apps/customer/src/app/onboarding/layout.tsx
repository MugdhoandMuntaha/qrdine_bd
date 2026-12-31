import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Dining Preferences',
  description: 'Personalize your dietary preferences, spice level, and contact details for faster QR ordering.',
};

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
