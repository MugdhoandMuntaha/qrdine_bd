'use client';

import { useRouter } from 'next/navigation';
import { QrScannerView } from '@/components/QrScannerView';

export default function ScanQrPage() {
  const router = useRouter();

  return (
    <QrScannerView
      mode="page"
      onClose={() => {
        if (window.history.length > 1) router.back();
        else router.push('/');
      }}
    />
  );
}
