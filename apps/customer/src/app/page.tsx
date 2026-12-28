import Link from 'next/link';
import { Camera, User, QrCode, UtensilsCrossed, BellRing } from 'lucide-react';
import { APP_URLS } from '@qrdine/ui/urls';
import { BrandMark } from '@/components/BrandMark';
import { QuickQrBar } from '@/components/QuickQrBar';

export default function CustomerHomePage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-[#6D0D02] pb-16 text-white">
      {/* Top Brand & Account Bar */}
      <header className="mx-auto flex h-[68px] max-w-[520px] items-center justify-between px-5 pt-2 md:max-w-[980px]">
        <Link href="/" className="flex items-center gap-2.5" aria-label="QR Dine Home">
          <BrandMark className="h-10 w-10 text-[#FF943B]" />
          <span className="font-display text-[20px] tracking-[0.02em] text-[#FF943B]">
            QR DINE
          </span>
        </Link>

        <div className="flex items-center gap-3.5">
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
        {/* Poster Onboarding Hero */}
        <section className="grid grid-cols-1 items-center gap-6 pt-4 lg:grid-cols-12 lg:gap-10 lg:pt-8">
          <div className="space-y-6 lg:col-span-7">
            <h1 className="font-display text-[52px] leading-[0.96] tracking-[-0.01em] text-[#FF943B] sm:text-[64px] lg:text-[72px]">
              Don&apos;t eat light,
              <br />
              always eat
              <br />
              really tasty
            </h1>

            <p className="max-w-[420px] text-[15px] leading-relaxed text-white/80">
              Scan the QR code on your restaurant table to open that venue&apos;s live menu, custom theme, and instant table ordering.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/scan"
                className="fd-pill-orange min-h-[50px] px-7 text-[15px]"
              >
                <Camera className="h-4.5 w-4.5" strokeWidth={2.3} />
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

        {/* How It Works — QR-First Experience */}
        <section aria-labelledby="how-it-works-heading" className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="how-it-works-heading"
              className="font-display text-[28px] leading-none text-[#FF943B]"
            >
              How It Works
            </h2>
            <span className="rounded-full bg-[#7F2A20] px-3 py-1 text-[12px] font-semibold text-white/90">
              Table QR Only
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col justify-between rounded-[28px] bg-[#DE950C] p-5 text-black">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/14">
                <QrCode className="h-5 w-5" strokeWidth={2.3} />
              </div>
              <div className="mt-5">
                <h3 className="text-[19px] font-bold leading-tight">Scan Table QR</h3>
                <p className="mt-1.5 text-[13.5px] font-medium leading-snug text-black/80">
                  Point your phone camera or our scanner at the QR code placed on your restaurant table.
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[28px] bg-[#0C8FDE] p-5 text-black">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/14">
                <UtensilsCrossed className="h-5 w-5" strokeWidth={2.3} />
              </div>
              <div className="mt-5">
                <h3 className="text-[19px] font-bold leading-tight">Explore Their Menu</h3>
                <p className="mt-1.5 text-[13.5px] font-medium leading-snug text-black/80">
                  That restaurant&apos;s own menu, dishes, prices, and selected storefront theme load automatically.
                </p>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[28px] bg-[#7F2A20] p-5 text-white">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF943B] text-black">
                <BellRing className="h-5 w-5" strokeWidth={2.3} />
              </div>
              <div className="mt-5">
                <h3 className="text-[19px] font-bold leading-tight">Order &amp; Track Live</h3>
                <p className="mt-1.5 text-[13.5px] leading-snug text-white/80">
                  Place your order right from the table, call a waiter, and watch kitchen prep updates in real time.
                </p>
              </div>
            </div>
          </div>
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
