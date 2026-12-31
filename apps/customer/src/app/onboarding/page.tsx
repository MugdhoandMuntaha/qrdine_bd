'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flame,
  Save,
  Sparkles,
  UserCheck,
  UtensilsCrossed,
} from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { TierBadge } from '@/components/TierBadge';
import { useCustomerTheme } from '@/lib/theme';
import { useAutosave } from '@/lib/hooks';
import { validateBdPhone, validateField } from '@/lib/validation';

interface OnboardingDraft {
  fullName: string;
  whatsapp: string;
  city: string;
  dietaryTags: string[];
  spiceLevel: number;
  dietaryNotes: string;
  referralCode: string;
}

const INITIAL_DRAFT: OnboardingDraft = {
  fullName: '',
  whatsapp: '',
  city: 'Dhaka',
  dietaryTags: ['Halal'],
  spiceLevel: 2,
  dietaryNotes: '',
  referralCode: '',
};

const DIETARY_OPTIONS = ['Halal', 'Vegetarian', 'Vegan', 'Gluten-Free', 'Nut Allergy', 'Dairy-Free'];

export default function CustomerOnboardingPage() {
  const router = useRouter();
  const theme = useCustomerTheme();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draft, setDraft] = useState<OnboardingDraft>(INITIAL_DRAFT);
  const [hydrated, setHydrated] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('qrdine_onboarding_draft_v1');
      if (saved) {
        setDraft({ ...INITIAL_DRAFT, ...(JSON.parse(saved) as Partial<OnboardingDraft>) });
      }
    } catch {
      // ignore
    }
    setHydrated(true);
  }, []);

  const { status: autosaveStatus, lastSavedAt, clearDraft } = useAutosave({
    storageKey: 'qrdine_onboarding_draft_v1',
    data: draft,
    enabled: hydrated,
    delayMs: 650,
  });

  const nameError = validateField(draft.fullName, {
    required: 'Please enter your name.',
    minLength: { value: 2, message: 'Name must be at least 2 characters.' },
  });
  const phoneError = validateBdPhone(draft.whatsapp, false);

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';

  const cardCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] shadow-md'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C] shadow-md'
      : 'border border-white/14 bg-[#530901]/85 text-white shadow-xl';

  const inputCls = isCrispy
    ? 'border border-[#EEDBC9] bg-white text-[#140905] placeholder:text-[#7B716A]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-[#F8FCF8] text-[#1C1C1C] placeholder:text-[#545454]'
      : 'border border-white/20 bg-white/10 text-white placeholder:text-white/45';

  const primaryBtnCls = isCrispy
    ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
    : isFresh
      ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  const toggleDietary = (tag: string) => {
    setDraft((prev) => ({
      ...prev,
      dietaryTags: prev.dietaryTags.includes(tag)
        ? prev.dietaryTags.filter((t) => t !== tag)
        : [...prev.dietaryTags, tag],
    }));
  };

  const handleFinish = async () => {
    setTouched({ fullName: true, whatsapp: true });
    if (nameError || phoneError) {
      setStep(1);
      setErrorMsg(nameError || phoneError || 'Please fix the highlighted fields.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const mergedNotes = [draft.dietaryTags.join(', '), draft.dietaryNotes.trim()]
        .filter(Boolean)
        .join(' — ');

      const res = await fetch('/api/customer/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: draft.fullName.trim(),
          whatsappNumber: draft.whatsapp.trim() || null,
          defaultCity: draft.city.trim() || null,
          dietaryNotes: mergedNotes || null,
        }),
      });

      window.localStorage.setItem('qrdine_onboarding_completed', 'true');
      window.localStorage.setItem('qrdine_customer_preferences', JSON.stringify(draft));
      clearDraft();

      if (res.ok) {
        setDoneMessage('Profile & dining preferences saved to your account.');
      } else {
        setDoneMessage('Preferences saved locally! Sign in anytime to sync across devices.');
      }
    } catch {
      window.localStorage.setItem('qrdine_customer_preferences', JSON.stringify(draft));
      setDoneMessage('Preferences saved locally on this device.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ct-shell min-h-screen pb-16">
      <CustomerTopBar
        title="Dining Onboarding"
        backHref="/"
        rightSlot={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/10 px-3 py-1 text-[11px] font-semibold">
            <Save className="h-3.5 w-3.5" />
            {autosaveStatus === 'saving'
              ? 'Saving…'
              : autosaveStatus === 'saved' && lastSavedAt
                ? `Saved ${lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : 'Autosave on'}
          </span>
        }
      />

      <main className="mx-auto max-w-[680px] space-y-6 px-4 pt-6">
        {/* Progress Header */}
        <section className={`rounded-[24px] p-5 sm:p-6 ${cardCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] opacity-70">
                Step {step} of 3
              </p>
              <h1 className="mt-1 font-display text-[26px] leading-tight sm:text-[30px]">
                Personalize Your QR Dine
              </h1>
            </div>
            <TierBadge tier="bronze" points={0} compact lightSurface={isCrispy || isFresh} />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {[1, 2, 3].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStep(s as 1 | 2 | 3)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  s <= step
                    ? isCrispy
                      ? 'bg-[#E3430C]'
                      : isFresh
                        ? 'bg-[#03A601]'
                        : 'bg-[#FF943B]'
                    : 'bg-current/15'
                }`}
                aria-label={`Jump to step ${s}`}
              />
            ))}
          </div>
        </section>

        {errorMsg && (
          <div
            className={`rounded-2xl border px-4 py-3 text-[13px] font-medium ${
              isCrispy || isFresh
                ? 'border-red-300 bg-red-50 text-red-800'
                : 'border-red-400/40 bg-red-500/15 text-red-200'
            }`}
          >
            {errorMsg}
          </div>
        )}

        {doneMessage ? (
          <section className={`rounded-[24px] p-6 text-center sm:p-8 ${cardCls}`}>
            <CheckCircle2
              className={`mx-auto h-12 w-12 ${isCrispy || isFresh ? 'text-emerald-600' : 'text-emerald-400'}`}
            />
            <h2 className="mt-3 text-[22px] font-bold">You&apos;re All Set!</h2>
            <p className="mt-1.5 text-[14px] opacity-80">{doneMessage}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/profile"
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-[14px] font-bold ${primaryBtnCls}`}
              >
                View My Profile
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => router.push('/customer/orders')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-current/20 px-5 text-[14px] font-semibold"
              >
                View Orders
              </button>
            </div>
          </section>
        ) : (
          <section className={`rounded-[24px] p-5 sm:p-6 ${cardCls}`}>
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <UserCheck className="h-5 w-5 opacity-80" />
                  <h2 className="text-[18px] font-bold">Basic Details</h2>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-semibold">Full Name *</label>
                  <input
                    type="text"
                    value={draft.fullName}
                    onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                    onChange={(e) => setDraft((d) => ({ ...d, fullName: e.target.value }))}
                    placeholder="e.g. Arafat Rahman"
                    className={`min-h-[46px] w-full rounded-xl px-3.5 text-[14px] focus:outline-none ${inputCls}`}
                  />
                  {touched.fullName && nameError && (
                    <p className={`text-[12px] font-medium ${isCrispy || isFresh ? 'text-red-600' : 'text-red-300'}`}>{nameError}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-semibold">WhatsApp / Mobile (Optional)</label>
                  <input
                    type="tel"
                    value={draft.whatsapp}
                    onBlur={() => setTouched((t) => ({ ...t, whatsapp: true }))}
                    onChange={(e) => setDraft((d) => ({ ...d, whatsapp: e.target.value }))}
                    placeholder="017XXXXXXXX"
                    className={`min-h-[46px] w-full rounded-xl px-3.5 text-[14px] focus:outline-none ${inputCls}`}
                  />
                  {touched.whatsapp && phoneError && (
                    <p className={`text-[12px] font-medium ${isCrispy || isFresh ? 'text-red-600' : 'text-red-300'}`}>{phoneError}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-semibold">City</label>
                  <input
                    type="text"
                    value={draft.city}
                    onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))}
                    placeholder="Dhaka, Chattogram, Sylhet…"
                    className={`min-h-[46px] w-full rounded-xl px-3.5 text-[14px] focus:outline-none ${inputCls}`}
                  />
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="flex items-center gap-2.5">
                  <UtensilsCrossed className="h-5 w-5 opacity-80" />
                  <h2 className="text-[18px] font-bold">Dietary & Spice Preferences</h2>
                </div>

                <div className="space-y-2">
                  <label className="block text-[12.5px] font-semibold">Dietary Tags</label>
                  <div className="flex flex-wrap gap-2">
                    {DIETARY_OPTIONS.map((tag) => {
                      const active = draft.dietaryTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleDietary(tag)}
                          className={`min-h-[40px] rounded-full px-4 text-[13px] font-semibold transition ${
                            active
                              ? primaryBtnCls
                              : 'border border-current/20 opacity-80 hover:opacity-100'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center justify-between text-[12.5px] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Flame className="h-4 w-4 text-orange-400" />
                      Preferred Spice Level
                    </span>
                    <span>{draft.spiceLevel} / 5</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={draft.spiceLevel}
                    onChange={(e) => setDraft((d) => ({ ...d, spiceLevel: Number(e.target.value) }))}
                    className="w-full accent-[#FF943B]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-semibold">Allergy or Kitchen Notes</label>
                  <textarea
                    rows={3}
                    value={draft.dietaryNotes}
                    onChange={(e) => setDraft((d) => ({ ...d, dietaryNotes: e.target.value }))}
                    placeholder="e.g. No peanuts, less oil, extra crispy…"
                    className={`w-full rounded-xl p-3.5 text-[14px] focus:outline-none ${inputCls}`}
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="h-5 w-5 opacity-80" />
                  <h2 className="text-[18px] font-bold">Referral & Review</h2>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12.5px] font-semibold">
                    Friend&apos;s Referral Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={draft.referralCode}
                    onChange={(e) => setDraft((d) => ({ ...d, referralCode: e.target.value.toUpperCase() }))}
                    placeholder="e.g. QRDINE-50"
                    className={`min-h-[46px] w-full rounded-xl px-3.5 font-mono text-[14px] uppercase focus:outline-none ${inputCls}`}
                  />
                </div>

                <div className="rounded-2xl border border-current/15 p-4 text-[13px] space-y-1.5">
                  <p>
                    <span className="opacity-70">Name:</span>{' '}
                    <strong>{draft.fullName || 'Not set'}</strong>
                  </p>
                  <p>
                    <span className="opacity-70">City:</span> <strong>{draft.city || '—'}</strong>
                  </p>
                  <p>
                    <span className="opacity-70">Dietary:</span>{' '}
                    <strong>{draft.dietaryTags.join(', ') || 'None'}</strong>
                  </p>
                  <p>
                    <span className="opacity-70">Spice:</span> <strong>{draft.spiceLevel}/5</strong>
                  </p>
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-current/20 px-4 text-[13.5px] font-semibold disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" />
                Previous
              </button>

              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 1) {
                      setTouched({ fullName: true, whatsapp: true });
                      if (nameError || phoneError) return;
                    }
                    setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s));
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-6 text-[13.5px] font-bold ${primaryBtnCls}`}
                >
                  Next
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleFinish}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-6 text-[13.5px] font-bold disabled:opacity-50 ${primaryBtnCls}`}
                >
                  {submitting ? 'Saving…' : 'Complete Setup'}
                  <CheckCircle2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
