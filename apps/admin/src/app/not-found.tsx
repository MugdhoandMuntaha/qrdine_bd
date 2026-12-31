import Link from 'next/link';
import { Compass, Home } from 'lucide-react';

export default function AdminNotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 py-12 text-[var(--label)]">
      <div className="w-full max-w-[460px] rounded-2xl border border-[var(--separator)] bg-[var(--bg-elevated)] p-8 text-center shadow-lg">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--fill-2)] text-[var(--accent-text)]">
          <Compass className="h-6 w-6" />
        </div>
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--label-3)]">
          Error 404
        </p>
        <h1 className="mt-1 text-[24px] font-bold tracking-[-0.02em]">Page Not Found</h1>
        <p className="mt-2 text-[14px] text-[var(--label-2)]">
          The admin route you requested does not exist or has been moved.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-fill)] px-5 text-[13.5px] font-semibold text-white transition hover:opacity-90"
        >
          <Home className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>
    </main>
  );
}
