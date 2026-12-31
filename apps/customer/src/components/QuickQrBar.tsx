'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QrCode, ArrowRight, UtensilsCrossed, Camera } from 'lucide-react';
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
  const [qrMsg, setQrMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastRest, setLastRest] = useState<LastRestaurant | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('qrdine_last_restaurant');
      if (raw) {
        const parsed = JSON.parse(raw) as LastRestaurant;
        if (parsed?.slug && parsed?.name && (parsed.tableId || parsed.tableNumber)) {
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
    if (!clean) {
      setQrMsg({ type: 'err', text: 'Please enter a table QR code or paste a QR link.' });
      return;
    }
    if (clean.length < 3) {
      setQrMsg({ type: 'err', text: 'QR code must be at least 3 characters.' });
      return;
    }
    setQrMsg({ type: 'ok', text: `Opening table code "${clean}"…` });
    router.push(`/q/${encodeURIComponent(clean)}`);
  }

  const lastHref = lastRest
    ? (() => {
        const qs = new URLSearchParams();
        if (lastRest.tableId) qs.set('tableId', lastRest.tableId);
        if (lastRest.tableNumber) qs.set('tableNumber', lastRest.tableNumber);
        const query = qs.toString();
        return query
          ? `/r/${encodeURIComponent(lastRest.slug)}?${query}`
          : `/r/${encodeURIComponent(lastRest.slug)}`;
      })()
    : null;

  return (
    <div className="space-y-3">
      {lastRest && lastHref && (
        <Link
          href={lastHref}
          className="flex min-h-[72px] items-center justify-between gap-3 rounded-[26px] border border-white/14 bg-[#530901] px-5 py-3.5 text-white transition hover:bg-[#5e0b02] active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF943B]/18 text-[#FF943B]">
              <UtensilsCrossed className="h-4.5 w-4.5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-white/65">
                Continue Ordering
              </p>
              <p className="truncate text-[16px] font-bold leading-tight text-white">
                {lastRest.name}
                {lastRest.tableNumber ? ` · Table ${lastRest.tableNumber}` : ''}
              </p>
            </div>
          </div>
          <span className="fd-pill-orange shrink-0 px-4 py-2 text-[13px]">
            Resume
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
          </span>
        </Link>
      )}

      <form
        onSubmit={handleOpen}
        className="flex items-center gap-1.5 rounded-full bg-[#7F2A20] p-1.5 pl-4"
      >
        <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
          <QrCode className="h-4.5 w-4.5 shrink-0 text-white/85" strokeWidth={2} />
          <input
            id="quick-qr-input"
            name="qrCode"
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              if (qrMsg) setQrMsg(null);
            }}
            placeholder="Table QR code…"
            aria-label="Table QR code or link"
            className="h-[40px] w-full bg-transparent text-[14px] text-white placeholder:text-white/70 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          aria-label="Scan QR with camera"
          className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full bg-[#FF943B] text-black transition hover:bg-[#FFA65C] active:scale-95"
        >
          <Camera className="h-4.5 w-4.5" strokeWidth={2.2} />
        </button>
        <button
          type="submit"
          className="fd-pill-white h-[40px] shrink-0 px-4 text-[13px]"
        >
          Open
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
        </button>
      </form>

      {qrMsg && (
        <p
          role="status"
          className={`px-3 text-[12.5px] font-semibold ${
            qrMsg.type === 'ok' ? 'text-emerald-300' : 'text-[#FFD29D]'
          }`}
        >
          {qrMsg.text}
        </p>
      )}

      {scannerOpen && (
        <QrScannerView mode="modal" onClose={() => setScannerOpen(false)} />
      )}
    </div>
  );
}
