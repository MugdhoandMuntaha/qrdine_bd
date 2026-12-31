'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { readLastRestaurantMenuHref } from '@/lib/lastRestaurant';

export default function ScanRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace(readLastRestaurantMenuHref('/'));
  }, [router]);

  return null;
}
