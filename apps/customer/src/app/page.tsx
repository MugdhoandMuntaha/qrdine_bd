import Link from 'next/link';
import { Camera, ArrowRight, User, UtensilsCrossed, MapPin } from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
import { BrandMark } from '@/components/BrandMark';
import { QuickQrBar } from '@/components/QuickQrBar';

export const dynamic = 'force-dynamic';

interface RestaurantRow {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  operational_status: string;
  onboarding_status: string;
}

async function fetchApprovedRestaurants(): Promise<RestaurantRow[]> {
  const apiUrl = process.env.API_INTERNAL_URL || 'http://localhost:3000';
  try {
    const res = await fetch(`${apiUrl}/api/public/restaurants`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.restaurants) ? data.restaurants : [];
  } catch {
    return [];
  }
}

export default async function CustomerHomePage() {
  const restaurants = await fetchApprovedRestaurants();

  return (
    <div className="min-h-screen overflow-x-clip bg-[#6D0D02] pb-16 text-white">
      {/* Screen 1 — Top Brand & Progress Bar */}
      <header className="mx-auto flex h-[68px] max-w-[520px] items-center justify-between px-5 pt-2 md:max-w-[980px]">
        <Link href="/" className="flex items-center gap-2.5" aria-label="QR Dine Home">
          <BrandMark className="h-10 w-10 text-[#FF943B]" />
          <span className="font-display text-[20px] tracking-[0.02em] text-[#FF943B]">
            QR DINE
          </span>
        </Link>

        <div className="flex items-center gap-3.5">
          {/* 4-dot onboarding indicator matching the reference shot */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-[#953C25]" />
            <span className="h-2 w-2 rounded-full bg-[#FF943B]" />
            <span className="h-2 w-2 rounded-full bg-[#953C25]" />
            <span className="h-2 w-2 rounded-full bg-[#953C25]" />
          </div>

          <Link
            href="/customer/orders"
            aria-label="My Orders and Account"
            className="fd-icon-btn"
          >
            <User className="h-4.5 w-4.5" strokeWidth={2.1} />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[520px] space-y-8 px-5 md:max-w-[980px]">
        {/* Screen 1 — Poster Onboarding Hero */}
        <section className="grid grid-cols-1 items-center gap-6 pt-4 lg:grid-cols-12 lg:gap-10 lg:pt-8">
          <div className="space-y-6 lg:col-span-7">
            <h1 className="font-display text-[52px] leading-[0.96] tracking-[-0.01em] text-[#FF943B] sm:text-[64px] lg:text-[72px]">
              Don&apos;t eat light,
              <br />
              always eat
              <br />
              really tasty
            </h1>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#restaurants"
                className="fd-pill-orange min-h-[48px] px-7 text-[15px]"
              >
                Get Started
              </a>
              <Link
                href="/scan"
                className="fd-pill-maroon min-h-[48px] px-5 text-[14px]"
              >
                <Camera className="h-4 w-4" strokeWidth={2.2} />
                Scan Table QR
              </Link>
            </div>

            <div className="max-w-[460px] pt-1">
              <QuickQrBar />
            </div>
          </div>

          {/* Studio cutout spaghetti visual seamlessly blended into #6D0D02 */}
          <div className="relative -mt-6 flex items-end justify-center overflow-hidden lg:col-span-5 lg:mt-0">
            <img
              src="/images/hero-spaghetti.jpg"
              alt="Delicious spaghetti twirled on a fork"
              style={{
                WebkitMaskImage:
                  'radial-gradient(ellipse 74% 86% at 50% 68%, #000 56%, transparent 100%)',
                maskImage:
                  'radial-gradient(ellipse 74% 86% at 50% 68%, #000 56%, transparent 100%)',
              }}
              className="mx-auto h-[290px] w-[320px] select-none object-cover object-[50%_72%] lg:h-[430px] lg:w-[400px]"
            />
          </div>
        </section>

        {/* Restaurants Showcase — Alternating Mustard Gold & Cobalt Blue Cards */}
        <section id="restaurants" className="scroll-mt-8 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-[28px] leading-none text-[#FF943B]">
              Restaurants
            </h2>
            <span className="rounded-full bg-[#7F2A20] px-3 py-1 text-[12px] font-semibold tabular-nums text-white/90">
              {restaurants.length} live
            </span>
          </div>

          {restaurants.length === 0 ? (
            <div className="fd-card-maroon px-6 py-12 text-center">
              <UtensilsCrossed className="mx-auto h-8 w-8 text-[#FF943B]" strokeWidth={1.8} />
              <p className="font-display mt-3 text-[24px] text-white">No Menus Yet</p>
              <p className="mx-auto mt-1 max-w-xs text-[14px] text-white/75">
                Scan a table QR code at a participating venue or check back shortly.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {restaurants.map((r, idx) => {
                const isGold = idx % 2 === 0;
                const statusLabel = r.operational_status.replace(/_/g, ' ');
                const isOpen = r.operational_status === 'open';
                return (
                  <Link
                    key={r.id}
                    href={`/r/${r.slug}`}
                    className={`group flex min-h-[208px] flex-col justify-between rounded-[30px] p-5 text-black transition active:scale-[0.99] ${
                      isGold ? 'bg-[#DE950C]' : 'bg-[#0C8FDE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/14 font-display text-[24px] leading-none text-black">
                        {r.name.charAt(0).toUpperCase()}
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-[12px] font-bold capitalize ${
                          isOpen ? 'bg-black text-white' : 'bg-white/85 text-black'
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <div className="my-4">
                      <h3 className="text-[22px] font-bold leading-tight tracking-[-0.015em] text-black">
                        {r.name}
                      </h3>
                      <p className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-black/75">
                        <MapPin className="h-3.5 w-3.5" strokeWidth={2.2} />
                        {r.city || 'Bangladesh'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="fd-pill-white min-h-[42px] px-5 text-[14px]">
                        View Menu
                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2.4} />
                      </span>
                      {r.slug === 'demo-bistro' && (
                        <span className="text-[12px] font-bold text-black/75">
                          Table QR Ready
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Minimal Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/12 pt-6 text-[13px] text-white/75">
          <div className="flex flex-wrap gap-5">
            <Link href="/customer/orders" className="font-medium transition hover:text-[#FF943B]">
              My Orders
            </Link>
            <Link href="/login" className="font-medium transition hover:text-[#FF943B]">
              Sign In
            </Link>
            <Link href="/register" className="font-medium transition hover:text-[#FF943B]">
              Create Account
            </Link>
          </div>
          <div className="flex flex-wrap gap-4 text-white/55">
            <a href={APP_URLS.admin} className="transition hover:text-white">Admin</a>
            <a href={APP_URLS.staff} className="transition hover:text-white">POS</a>
            <a href={APP_URLS.kitchen} className="transition hover:text-white">KDS</a>
          </div>
        </footer>
      </main>
    </div>
  );
}
