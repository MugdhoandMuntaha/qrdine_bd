'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Gift,
  Plus,
  Share2,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { TierProgressCard } from '@/components/TierBadge';
import {
  ReusableDataTable,
  type BulkActionItem,
  type DataTableColumn,
  type DataTableFilterFacet,
} from '@/components/ReusableDataTable';
import { useCustomerTheme } from '@/lib/theme';
import { validateField } from '@/lib/validation';

interface ReferralRecord {
  id: string;
  inviteeName: string;
  restaurantName: string;
  status: 'pending' | 'completed' | 'rewarded';
  rewardPoints: number;
  dateLabel: string;
  codeUsed: string;
}

export default function CustomerReferralsPage() {
  const theme = useCustomerTheme();
  const [records, setRecords] = useState<ReferralRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [inviteeName, setInviteeName] = useState('');
  const [inviteRestaurant, setInviteRestaurant] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const referralCode = 'QRDINE-VIP250';
  const [referralUrl, setReferralUrl] = useState(`https://qrdine.app/onboarding?ref=${referralCode}`);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setReferralUrl(`${window.location.origin}/onboarding?ref=${referralCode}`);
    }
    try {
      const saved = window.localStorage.getItem('qrdine_referral_records_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setRecords(parsed as ReferralRecord[]);
      }
    } catch {
      setToast({ type: 'error', text: 'Could not read saved referral history from this browser.' });
    } finally {
      setLoading(false);
    }
  }, []);

  const persistRecords = (next: ReferralRecord[]) => {
    setRecords(next);
    try {
      window.localStorage.setItem('qrdine_referral_records_v1', JSON.stringify(next));
    } catch {
      setToast({ type: 'error', text: 'Could not save referral updates locally.' });
    }
  };

  const totalEarned = useMemo(
    () => records.filter((r) => r.status === 'rewarded').reduce((s, r) => s + r.rewardPoints, 0),
    [records]
  );

  const isCrispy = theme === 'crispy_flame_cream';
  const isFresh = theme === 'fresh_market_green';
  const lightSurface = isCrispy || isFresh;

  const cardCls = isCrispy
    ? 'border border-[#EEDBC9] bg-[#FDFCFA] text-[#140905] shadow-md'
    : isFresh
      ? 'border border-[#DCE9DB] bg-white text-[#1C1C1C] shadow-md'
      : 'border border-white/14 bg-[#530901]/85 text-white shadow-xl';

  const inputCls = isCrispy
    ? 'border border-[#EEDBC9] bg-white text-[#140905] placeholder:text-[#7B716A]'
    : isFresh
      ? 'border border-[#DCE9DB] bg-[#F8FCF8] text-[#1C1C1C] placeholder:text-[#545454]'
      : 'border border-white/20 bg-white/10 text-white placeholder:text-white/50';

  const primaryBtnCls = isCrispy
    ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
    : isFresh
      ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      setToast({ type: 'success', text: 'Referral link copied to clipboard.' });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setToast({ type: 'error', text: 'Copy failed — please select and copy the code manually.' });
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Join QR Dine & Get Bonus Points',
          text: `Use my QR Dine code ${referralCode} on your next table order!`,
          url: referralUrl,
        });
        setToast({ type: 'success', text: 'Referral invite shared.' });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopy();
  };

  const handleAddInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateField(inviteeName, {
      required: "Please enter your friend's name.",
      minLength: { value: 2, message: 'Name must be at least 2 characters.' },
    });
    if (err) {
      setToast({ type: 'error', text: err });
      return;
    }
    const newRecord: ReferralRecord = {
      id: `ref-${Date.now()}`,
      inviteeName: inviteeName.trim(),
      restaurantName: inviteRestaurant.trim() || 'Any QR Dine Venue',
      status: 'pending',
      rewardPoints: 250,
      dateLabel: new Date().toISOString().slice(0, 10),
      codeUsed: referralCode,
    };
    persistRecords([newRecord, ...records]);
    setInviteeName('');
    setInviteRestaurant('');
    setToast({ type: 'success', text: `Invite tracked for ${newRecord.inviteeName}. Share your link to complete!` });
  };

  const columns: DataTableColumn<ReferralRecord>[] = [
    {
      key: 'invitee',
      header: 'Friend',
      sortable: true,
      sortValue: (r) => r.inviteeName,
      render: (r) => (
        <div>
          <p className="font-bold">{r.inviteeName}</p>
          <p className="text-[11.5px] opacity-65">{r.restaurantName}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
            r.status === 'rewarded'
              ? lightSurface
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-emerald-500/20 text-emerald-300'
              : r.status === 'completed'
                ? lightSurface
                  ? 'bg-sky-100 text-sky-800'
                  : 'bg-sky-500/20 text-sky-300'
                : lightSurface
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-amber-500/20 text-amber-300'
          }`}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: 'points',
      header: 'Points',
      sortable: true,
      sortValue: (r) => r.rewardPoints,
      render: (r) => <span className="font-bold tabular-nums">+{r.rewardPoints} pts</span>,
    },
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      sortValue: (r) => r.dateLabel,
      render: (r) => <span className="opacity-75 tabular-nums">{r.dateLabel}</span>,
    },
  ];

  const facets: DataTableFilterFacet<ReferralRecord>[] = [
    {
      key: 'status',
      label: 'Status',
      options: [
        { value: 'rewarded', label: 'Rewarded' },
        { value: 'completed', label: 'Completed' },
        { value: 'pending', label: 'Pending' },
      ],
      matches: (row, val) => row.status === val,
    },
  ];

  const bulkActions: BulkActionItem<ReferralRecord>[] = [
    {
      id: 'export',
      label: 'Export CSV',
      onAction: (selected) => {
        try {
          const csv = [
            'id,invitee,restaurant,status,points,date',
            ...selected.map(
              (r) =>
                `${r.id},"${r.inviteeName}","${r.restaurantName}",${r.status},${r.rewardPoints},${r.dateLabel}`
            ),
          ].join('\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'qrdine-referrals.csv';
          a.click();
          URL.revokeObjectURL(url);
          setToast({ type: 'success', text: `Exported ${selected.length} referral record(s) to CSV.` });
        } catch {
          setToast({ type: 'error', text: 'Failed to export referral records.' });
        }
      },
    },
    {
      id: 'remove',
      label: 'Archive Selected',
      destructive: true,
      confirmTitle: 'Archive selected referrals?',
      confirmDescription: 'Archived referral entries will be removed from your local referral list.',
      onAction: (selected) => {
        const ids = new Set(selected.map((s) => s.id));
        persistRecords(records.filter((r) => !ids.has(r.id)));
        setToast({ type: 'success', text: `Archived ${selected.length} referral record(s).` });
      },
    },
  ];

  return (
    <div className="ct-shell min-h-screen pb-16">
      <CustomerTopBar title="Referrals & Affiliate" backHref="/" />

      <main className="mx-auto max-w-[920px] space-y-6 px-4 pt-6 sm:px-5">
        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-[13px] font-semibold ${
              toast.type === 'success'
                ? lightSurface
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                : lightSurface
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-red-400/45 bg-red-500/20 text-red-100'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${lightSurface ? 'text-emerald-600' : 'text-emerald-400'}`}
                />
              ) : (
                <AlertCircle
                  className={`h-4 w-4 shrink-0 ${lightSurface ? 'text-red-600' : 'text-red-300'}`}
                />
              )}
              <span>{toast.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="rounded-lg p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Hero Referral Card */}
        <section className={`rounded-[28px] p-6 sm:p-7 ${cardCls}`}>
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="max-w-[500px] space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.06em]">
                <Gift className="h-3.5 w-3.5" />
                Affiliate Partner Program
              </span>
              <h1 className="font-display text-[30px] leading-tight sm:text-[36px]">
                Invite Friends, Earn Free Meals
              </h1>
              <p className="text-[14px] leading-relaxed opacity-80">
                Share your personal QR Dine invite link. Every friend who completes their first table order earns both of you 250 bonus points.
              </p>
            </div>

            <div className="w-full max-w-[320px] space-y-3 rounded-2xl border border-current/15 p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] opacity-65">
                Your Referral Code
              </p>
              <p className="font-mono text-[20px] font-extrabold tracking-wider">{referralCode}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-bold ${primaryBtnCls}`}
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share referral link"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-current/20 px-3"
                >
                  <Share2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Stats + Tier Progress */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className={`rounded-[22px] p-5 ${cardCls}`}>
            <div className="flex items-center justify-between opacity-75">
              <span className="text-[12.5px] font-semibold">Total Invites</span>
              <Users className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[28px] font-extrabold tabular-nums">{records.length}</p>
          </div>

          <div className={`rounded-[22px] p-5 ${cardCls}`}>
            <div className="flex items-center justify-between opacity-75">
              <span className="text-[12.5px] font-semibold">Earned Points</span>
              <Wallet className="h-4.5 w-4.5" />
            </div>
            <p className="mt-2 text-[28px] font-extrabold tabular-nums">
              {totalEarned.toLocaleString()}
            </p>
          </div>

          <div className={`rounded-[22px] p-5 ${cardCls}`}>
            <div className="mb-2 flex items-center justify-between opacity-75">
              <span className="text-[12.5px] font-semibold">Affiliate Tier</span>
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <TierProgressCard tier="bronze" points={totalEarned} lightSurface={lightSurface} />
          </div>
        </section>

        {/* Log New Referral Invite */}
        <form onSubmit={handleAddInvite} className={`rounded-[24px] p-5 ${cardCls}`}>
          <h2 className="text-[16px] font-bold">Track a Friend Invite</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={inviteeName}
              onChange={(e) => setInviteeName(e.target.value)}
              placeholder="Friend's name *"
              className={`min-h-[44px] rounded-xl px-3.5 text-[13.5px] focus:outline-none ${inputCls}`}
            />
            <input
              type="text"
              value={inviteRestaurant}
              onChange={(e) => setInviteRestaurant(e.target.value)}
              placeholder="Restaurant (optional)"
              className={`min-h-[44px] rounded-xl px-3.5 text-[13.5px] focus:outline-none ${inputCls}`}
            />
            <button
              type="submit"
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-4 text-[13.5px] font-bold ${primaryBtnCls}`}
            >
              <Plus className="h-4 w-4" />
              Add Invite
            </button>
          </div>
        </form>

        {/* Reusable Data Table with Filtering & Bulk Actions */}
        <section className="space-y-3">
          <h2 className="text-[18px] font-bold">Referral Activity</h2>
          <ReusableDataTable
            rows={records}
            getRowId={(r) => r.id}
            columns={columns}
            searchPlaceholder="Search friend or restaurant…"
            searchText={(r) => `${r.inviteeName} ${r.restaurantName} ${r.codeUsed}`}
            facets={facets}
            bulkActions={bulkActions}
            loading={loading}
            emptyTitle="No referrals yet"
            emptyDescription="Share your referral link or add a friend invite above to start earning bonus points."
            lightSurface={lightSurface}
          />
        </section>
      </main>
    </div>
  );
}
