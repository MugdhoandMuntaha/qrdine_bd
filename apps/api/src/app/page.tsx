import { ensureBootstrapped, getDbEngineName } from '@/lib/db';

export const dynamic = 'force-dynamic';

const PORTALS = [
  { name: 'Customer Website', url: process.env.NEXT_PUBLIC_CUSTOMER_URL || 'http://localhost:3001', desc: 'QR menus, ordering, live tracking, auth' },
  { name: 'Restaurant Admin', url: process.env.NEXT_PUBLIC_ADMIN_URL || 'http://localhost:3002', desc: 'Menu, POS, analytics, CRM, email, team' },
  { name: 'Staff POS & Floor', url: process.env.NEXT_PUBLIC_STAFF_URL || 'http://localhost:3003', desc: 'Live orders, cashier POS, tables & QR, cash closing' },
  { name: 'Kitchen Display (KDS)', url: process.env.NEXT_PUBLIC_KITCHEN_URL || 'http://localhost:3004', desc: 'Real-time station queue & prep status' },
  { name: 'Super Admin Console', url: process.env.NEXT_PUBLIC_SUPER_ADMIN_URL || 'http://localhost:3005', desc: 'Tenants, plans, finance, security, platform config' },
];

export default async function ApiHomePage() {
  let dbReady = false;
  let dbEngine = getDbEngineName();
  try {
    await ensureBootstrapped();
    dbReady = true;
  } catch {
    dbReady = false;
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#C2410C]">
              QR Dine Monorepo Backend
            </p>
            <h1 className="mt-1 text-2xl font-bold text-zinc-900">API Gateway &amp; Realtime Hub</h1>
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              dbReady
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {dbReady ? `DB Ready (${dbEngine})` : 'DB Initializing'}
          </span>
        </div>

        <p className="mt-3 text-sm text-zinc-600">
          Serving all <code>/api/**</code> endpoints, authentication sessions, PostgreSQL/PGlite data, and SSE realtime streams for the 5 frontend Next.js apps.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {PORTALS.map((p) => (
            <a
              key={p.name}
              href={p.url}
              className="rounded-xl border border-zinc-200 p-4 transition hover:border-orange-300 hover:bg-orange-50/40"
            >
              <div className="text-sm font-semibold text-zinc-900">{p.name}</div>
              <div className="mt-0.5 text-xs text-zinc-500">{p.desc}</div>
              <div className="mt-2 font-mono text-xs text-[#C2410C]">{p.url}</div>
            </a>
          ))}
        </div>

        <div className="mt-6 flex items-center gap-4 border-t border-zinc-100 pt-4 text-xs">
          <a href="/api/health" className="font-semibold text-[#C2410C] hover:underline">
            GET /api/health
          </a>
          <a href="/api/public/restaurants" className="font-semibold text-[#C2410C] hover:underline">
            GET /api/public/restaurants
          </a>
        </div>
      </div>
    </main>
  );
}
