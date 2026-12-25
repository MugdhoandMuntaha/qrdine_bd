import React from 'react';
import Link from 'next/link';
import { Wrench, Clock, ShieldCheck } from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
import { CustomerTopBar } from '@/components/CustomerTopBar';

export const dynamic = 'force-dynamic';

interface MaintenanceState {
  maintenance_mode: boolean;
  maintenance_message: string;
  maintenance_scheduled_end: string | null;
  emergency_notice: string | null;
}

async function fetchMaintenanceState(): Promise<MaintenanceState> {
  const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:3000';
  try {
    const res = await fetch(`${apiUrl}/api/maintenance`, { cache: 'no-store' });
    if (res.ok) return await res.json();
  } catch {
    // Fallback below
  }
  return {
    maintenance_mode: false,
    maintenance_message: 'Platform maintenance status is temporarily unavailable.',
    maintenance_scheduled_end: null,
    emergency_notice: null,
  };
}

export default async function MaintenancePage() {
  const state = await fetchMaintenanceState();

  return (
    <div className="flex min-h-screen flex-col text-[var(--label)]">
      <CustomerTopBar backHref="/" backLabel="Home" title="Service Status" />

      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center px-4 py-10">
        <div className="apple-card p-7">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[var(--orange)]/12 text-[var(--orange)]">
              <Wrench className="h-6 w-6" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.02em] text-[var(--orange)]">
                {state.maintenance_mode ? 'Scheduled Maintenance' : 'Platform Operational'}
              </p>
              <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                QR Dine Service Notice
              </h1>
            </div>
          </div>

          <p className="mt-5 text-[14px] leading-relaxed text-[var(--label-2)]">
            {state.maintenance_mode
              ? state.maintenance_message
              : 'Platform maintenance is not currently active. You can return to the main menu portal.'}
          </p>

          {state.maintenance_scheduled_end && (
            <div className="mt-4 flex items-center gap-2.5 rounded-[12px] bg-[var(--fill-2)]/60 px-4 py-3 text-[13px] text-[var(--label-2)]">
              <Clock className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
              <span>
                Expected completion:{' '}
                <strong className="text-[var(--label)]">
                  {new Date(state.maintenance_scheduled_end).toLocaleString()}
                </strong>
              </span>
            </div>
          )}

          {state.emergency_notice && (
            <div className="mt-4 rounded-[12px] border border-[var(--orange)]/25 bg-[var(--orange)]/10 px-4 py-3 text-[13px] text-[var(--label)]">
              {state.emergency_notice}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--separator)] pt-5">
            <Link href="/" className="apple-btn-primary !min-h-[40px]">
              Return Home
            </Link>
            <a
              href={APP_URLS.superAdmin}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-text)] hover:underline"
            >
              <ShieldCheck className="h-4 w-4" />
              Super Admin Access
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
