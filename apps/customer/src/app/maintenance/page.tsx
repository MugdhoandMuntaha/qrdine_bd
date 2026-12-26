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
    <div className="flex min-h-screen flex-col bg-[#6D0D02] text-white">
      <CustomerTopBar backHref="/" backLabel="Home" title="Service Status" />

      <main className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center px-4 py-10">
        <div className="fd-card-maroon p-7">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FF943B] text-black">
              <Wrench className="h-6 w-6" strokeWidth={2.2} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#FF943B]">
                {state.maintenance_mode ? 'Scheduled Maintenance' : 'Platform Operational'}
              </p>
              <h1 className="font-display text-[26px] leading-tight text-white">
                Service Notice
              </h1>
            </div>
          </div>

          <p className="mt-5 text-[14px] leading-relaxed text-white/80">
            {state.maintenance_mode
              ? state.maintenance_message
              : 'Platform maintenance is not currently active. You can return to the main menu portal.'}
          </p>

          {state.maintenance_scheduled_end && (
            <div className="mt-4 flex items-center gap-2.5 rounded-[18px] bg-[#530901] px-4 py-3 text-[13px] text-white/80">
              <Clock className="h-4 w-4 shrink-0 text-[#FF943B]" />
              <span>
                Expected completion:{' '}
                <strong className="text-white">
                  {new Date(state.maintenance_scheduled_end).toLocaleString()}
                </strong>
              </span>
            </div>
          )}

          {state.emergency_notice && (
            <div className="mt-4 rounded-[18px] bg-[#DE950C] px-4 py-3 text-[13px] font-semibold text-black">
              {state.emergency_notice}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/12 pt-5">
            <Link href="/" className="fd-pill-white min-h-[44px] px-6 text-[14px]">
              Return Home
            </Link>
            <a
              href={APP_URLS.superAdmin}
              className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#FF943B] hover:underline"
            >
              <ShieldCheck className="h-4 w-4" />
              Super Admin
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
