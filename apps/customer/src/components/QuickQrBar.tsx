'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QrCode, ArrowRight, ChevronRight, UtensilsCrossed, Camera } from 'lucide-react';
import { QrScannerView } from '@/components/QrScannerView';

interface LastRestaurant {
  slug: string;
  name: string;
  tableId?: string | null;
  tableNumber?: string | null;
}

function extractQrCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/q\/([^/?#]+)/);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return trimmed;
}

export function QuickQrBar() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastRest, setLastRest] = useState<LastRestaurant | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('qrdine_last_restaurant');
      if (raw) {
        const parsed = JSON.parse(raw) as LastRestaurant;
        if (parsed?.slug && parsed?.name) {
          setLastRest(parsed);
        }
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  function handleOpen(e: React.FormEvent) {
    e.preventDefault();
    const clean = extractQrCode(code);
    if (!clean) return;
    router.push(`/q/${encodeURIComponent(clean)}`);
  }

  const lastHref = lastRest
    ? (() => {
        const qs = new URLSearchParams();
        if (lastRest.tableId) qs.set('tableId', lastRest.tableId);
        if (lastRest.tableNumber) qs.set('tableNumber', lastRest.tableNumber);
        const query = qs.toString();
        return query ? `/r/${encodeURIComponent(lastRest.slug)}?${query}` : `/r/${encodeURIComponent(lastRest.slug)}`;
      })()
    : null;

  return (
    <div className="space-y-3">
      {lastRest && lastHref && (
        <Link
          href={lastHref}
          className="apple-card flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 transition hover:bg-[var(--fill-2)]/40"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <UtensilsCrossed className="h-4 w-4" strokeWidth={1.85} />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-[var(--label-2)]">Continue Ordering</p>
              <p className="truncate text-[14px] font-semibold text-[var(--label)]">
                {lastRest.name}
                {lastRest.tableNumber ? ` · Table ${lastRest.tableNumber}` : ''}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--label-3)]" strokeWidth={2} />
        </Link>
      )}

      <form onSubmit={handleOpen} className="apple-card flex items-center gap-2 p-2">
        <div className="relative min-w-0 flex-1">
          <QrCode className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--label-2)]" strokeWidth={1.75} />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter table QR code or link…"
            aria-label="Table QR code or link"
            className="apple-field !min-h-[38px] !rounded-[10px] !bg-transparent pl-9 pr-2 !text-[14px] focus:!bg-[var(--fill-2)]/50"
          />
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          aria-label="Scan QR with camera"
          className="apple-btn-secondary !min-h-[38px] !w-[38px] shrink-0 !rounded-[10px] !px-0"
        >
          <Camera className="h-4 w-4" strokeWidth={1.85} />
        </button>
        <button
          type="submit"
          disabled={!code.trim()}
          className="apple-btn-primary !min-h-[38px] shrink-0 !rounded-[10px] !px-4"
        >
          Open
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </form>

      {scannerOpen && (
        <QrScannerView mode="modal" onClose={() => setScannerOpen(false)} />
      )}
    </div>
  );
}
