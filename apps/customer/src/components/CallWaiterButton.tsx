'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckCircle2,
  Droplets,
  Loader2,
  Receipt,
  Utensils,
  X,
} from 'lucide-react';
import { ModalPortal } from '@/components/ModalPortal';
import { readLastRestaurantContext, type StoredRestaurantContext } from '@/lib/lastRestaurant';
import type { CustomerThemeKey } from '@/lib/theme';

type ServiceRequestType = 'call_waiter' | 'water' | 'bill' | 'cutlery';

const SERVICE_ACTIONS: Array<{
  type: ServiceRequestType;
  label: string;
  sentMessage: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    type: 'call_waiter',
    label: 'Call Waiter',
    sentMessage: 'Waiter notified. Someone will be at your table shortly.',
    icon: BellRing,
  },
  {
    type: 'water',
    label: 'Request Water',
    sentMessage: 'Water request sent to the staff.',
    icon: Droplets,
  },
  {
    type: 'bill',
    label: 'Request Bill',
    sentMessage: 'Bill request sent. A waiter will bring it over.',
    icon: Receipt,
  },
  {
    type: 'cutlery',
    label: 'Extra Cutlery',
    sentMessage: 'Cutlery request sent to the staff.',
    icon: Utensils,
  },
];

const COOLDOWN_SECONDS = 15;

export function CallWaiterButton({
  theme,
  bagCount,
  pathname,
}: {
  theme: CustomerThemeKey;
  bagCount: number;
  pathname: string;
}) {
  const [ctx, setCtx] = useState<StoredRestaurantContext | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busyType, setBusyType] = useState<ServiceRequestType | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const sync = () => {
      setCtx(readLastRestaurantContext());
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('qrdine-context-updated', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('qrdine-context-updated', sync);
    };
  }, [pathname]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (!open) return;
    const prevLock = document.documentElement.getAttribute('data-scroll-locked');
    document.documentElement.setAttribute('data-scroll-locked', 'true');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevLock) {
        document.documentElement.setAttribute('data-scroll-locked', prevLock);
      } else {
        document.documentElement.removeAttribute('data-scroll-locked');
      }
    };
  }, [open]);

  const isSeated = Boolean(ctx?.restaurantId && ctx?.tableId);
  const hasFloatingBag = bagCount > 0 && pathname.startsWith('/r/');

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';
  const isLightTheme = isCrispy || isFresh;

  const fabColorCls = isCrispy
    ? 'bg-[#E3430C] text-white hover:bg-[#c93808] border border-black/10'
    : isFresh
      ? 'bg-[#03A601] text-white hover:bg-[#028a01] border border-black/10'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C] border border-black/15';

  const positionCls = hasFloatingBag
    ? 'bottom-[calc(168px+env(safe-area-inset-bottom))] right-3 md:bottom-[84px] md:right-6'
    : 'bottom-[calc(86px+env(safe-area-inset-bottom))] right-3 md:bottom-6 md:right-6';

  const dialogCls = isCrispy
    ? 'border border-[#EEDBC9] bg-white text-[#140905]'
    : isFresh
      ? 'border border-black/10 bg-white text-[#1C1C1C]'
      : 'border border-white/15 bg-[#530901] text-white';

  const actionBtnCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FAF1E8] text-[#140905] hover:bg-[#F3E2D2]'
    : isFresh
      ? 'border border-black/10 bg-[#F4F8F4] text-[#1C1C1C] hover:bg-[#E4F7E3]'
      : 'border border-white/15 bg-[#7F2A20] text-white hover:bg-[#923429]';

  const primaryActionBtnCls = isCrispy
    ? 'border border-[#E3430C] bg-[#E3430C] text-white hover:bg-[#c93808]'
    : isFresh
      ? 'border border-[#03A601] bg-[#03A601] text-white hover:bg-[#028a01]'
      : 'border border-[#FF943B] bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  const inputCls = isCrispy
    ? 'w-full min-h-[44px] rounded-xl border border-[#EEDBC9] bg-white px-3.5 text-[13.5px] text-[#140905] placeholder:text-[#140905]/45 outline-none transition focus:border-[#E3430C]'
    : isFresh
      ? 'w-full min-h-[44px] rounded-xl border border-black/15 bg-white px-3.5 text-[13.5px] text-[#1C1C1C] placeholder:text-black/45 outline-none transition focus:border-[#03A601]'
      : 'w-full min-h-[44px] rounded-xl border border-white/15 bg-[#6D0D02] px-3.5 text-[13.5px] text-white placeholder:text-white/55 outline-none transition focus:border-[#FF943B]';

  const mutedCls = isLightTheme ? 'text-[#5B5B5B]' : 'text-white/75';
  const accentIconCls = isCrispy
    ? 'text-[#E3430C]'
    : isFresh
      ? 'text-[#03A601]'
      : 'text-[#FF943B]';

  async function sendRequest(requestType: ServiceRequestType) {
    if (!ctx?.restaurantId || !ctx?.tableId || busyType || cooldown > 0) return;
    setBusyType(requestType);
    setFeedback(null);

    const trimmedNote = note.trim();
    const meta = SERVICE_ACTIONS.find((a) => a.type === requestType);

    try {
      const res = await fetch('/api/public/service-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: ctx.restaurantId,
          tableId: ctx.tableId,
          requestType,
          note: trimmedNote || undefined,
        }),
      });
      if (res.ok) {
        setNote('');
        setCooldown(COOLDOWN_SECONDS);
        setFeedback({
          type: 'ok',
          text: meta?.sentMessage || 'Request sent to the staff.',
        });
      } else {
        let errorText = 'Could not send request. Please try again.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) errorText = data.error;
        } catch {
          // ignore parse errors
        }
        setFeedback({ type: 'err', text: errorText });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Connection error. Please try again.' });
    } finally {
      setBusyType(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setCtx(readLastRestaurantContext());
          setFeedback(null);
          setOpen(true);
        }}
        aria-label={
          ctx?.tableNumber ? `Call Waiter for Table ${ctx.tableNumber}` : 'Call Waiter'
        }
        className={`ct-mobile-bottom-nav fixed z-30 inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[13px] font-bold shadow-[0_6px_18px_rgba(0,0,0,0.18)] transition-colors duration-200 focus-visible:outline-none active:scale-95 ${positionCls} ${fabColorCls}`}
      >
        <BellRing className="h-4 w-4 shrink-0" strokeWidth={2.3} />
        <span>Call Waiter</span>
        {ctx?.tableNumber ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              isLightTheme ? 'bg-white/20 text-white' : 'bg-black/15 text-black'
            }`}
          >
            T{ctx.tableNumber}
          </span>
        ) : null}
      </button>

      {open && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="call-waiter-dialog-title"
            className="fixed inset-0 z-[60] flex h-[100dvh] w-screen items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          >
            <div
              className={`w-full max-w-[400px] rounded-[24px] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.28)] ${dialogCls}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2
                    id="call-waiter-dialog-title"
                    className="text-[18px] font-bold leading-tight"
                  >
                    Table Service
                  </h2>
                  <p className={`mt-1 truncate text-[12.5px] ${mutedCls}`}>
                    {isSeated && ctx?.tableNumber
                      ? `Table ${ctx.tableNumber}${ctx.name ? ` · ${ctx.name}` : ''}`
                      : isSeated && ctx?.name
                        ? ctx.name
                        : 'Waiter Assistance'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close table service dialog"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                    isLightTheme
                      ? 'bg-black/[0.06] text-[#1C1C1C] hover:bg-black/[0.12]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  <X className="h-4.5 w-4.5" strokeWidth={2.2} />
                </button>
              </div>

              {isSeated ? (
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-2 gap-2.5">
                    {SERVICE_ACTIONS.map((action, index) => {
                      const Icon = action.icon;
                      const isBusy = busyType === action.type;
                      const isDisabled = busyType !== null || cooldown > 0;
                      const isPrimary = index === 0;
                      return (
                        <button
                          key={action.type}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => void sendRequest(action.type)}
                          className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-[13px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98] ${
                            isPrimary ? primaryActionBtnCls : actionBtnCls
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                          ) : (
                            <Icon
                              className={`h-4 w-4 shrink-0 ${isPrimary ? '' : accentIconCls}`}
                              strokeWidth={2.2}
                            />
                          )}
                          <span className="truncate">{action.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="call-waiter-note"
                      className={`mb-1.5 block text-[12px] font-semibold ${mutedCls}`}
                    >
                      Optional Note
                    </label>
                    <input
                      id="call-waiter-note"
                      type="text"
                      maxLength={240}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Optional note (e.g. extra napkins, baby chair)"
                      className={inputCls}
                    />
                  </div>

                  {cooldown > 0 && (
                    <p className={`text-[12px] font-medium ${mutedCls}`}>
                      You can send another request in {cooldown}s.
                    </p>
                  )}

                  {feedback && (
                    <div
                      role="status"
                      className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px] font-semibold ${
                        feedback.type === 'ok'
                          ? isLightTheme
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                            : 'border-emerald-400/35 bg-emerald-500/20 text-emerald-100'
                          : isLightTheme
                            ? 'border-red-200 bg-red-50 text-red-900'
                            : 'border-red-400/40 bg-red-500/20 text-red-100'
                      }`}
                    >
                      {feedback.type === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.3} />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.3} />
                      )}
                      <span>{feedback.text}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className={`mt-4 rounded-2xl border p-4 text-[13.5px] leading-relaxed ${
                    isLightTheme
                      ? 'border-black/10 bg-black/[0.03] text-[#3A3A3A]'
                      : 'border-white/15 bg-white/10 text-white/90'
                  }`}
                >
                  <p className="font-semibold">No active table detected</p>
                  <p className={`mt-1 text-[13px] ${mutedCls}`}>
                    To call a waiter to your table, scan the QR code printed on the table using your phone camera.
                  </p>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
