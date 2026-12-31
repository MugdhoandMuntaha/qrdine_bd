'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Gift,
  Share2,
  Sparkles,
  Users,
  Wallet,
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

interface ReferralRecord {
  id: string;
  inviteeName: string;
  restaurantName: string;
  status: 'pending' | 'completed' | 'rewarded';
  rewardPoints: number;
  dateLabel: string;
  codeUsed: string;
}

const DEFAULT_REFERRALS: ReferralRecord[] = [
  {
    id: 'ref-101',
    inviteeName: 'Nusrat Jahan',
    restaurantName: 'Spice Garden Dhaka',
    status: 'rewarded',
    rewardPoints: 250,
    dateLabel: '2026-12-29',
    codeUsed: 'QRDINE-MUGDHO',
  },
  {
    id: 'ref-102',
    inviteeName: 'Tanvir Ahmed',
    restaurantName: 'Flame & Crust',
    status: 'completed',
    rewardPoints: 150,
    dateLabel: '2026-12-30',
    codeUsed: 'QRDINE-MUGDHO',
  },
  {
    id: 'ref-103',
    inviteeName: 'Sadia Islam',
    restaurantName: 'Fresh Market Bistro',
    status: 'pending',
    rewardPoints: 150,
    dateLabel: '2026-12-31',
    codeUsed: 'QRDINE-MUGDHO',
  },
];

export default function CustomerReferralsPage() {
  const theme = useCustomerTheme();
  const [records, setRecords] = useState<ReferralRecord[]>(DEFAULT_REFERRALS);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState('');

  const referralCode = 'QRDINE-VIP250';
  const referralUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/onboarding?ref=${referralCode}`
      : `https://qrdine.app/onboarding?ref=${referralCode}`;

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const saved = window.localStorage.getItem('qrdine_referral_records_v1');
        if (saved) {
          setRecords(JSON.parse(saved) as ReferralRecord[]);
        }
      } catch {
        // ignore
      }
      setLoading(false);
    }, 220);
    return () => clearTimeout(timer);
  }, []);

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

  const primaryBtnCls = isCrispy
    ? 'bg-[#E3430C] text-white hover:bg-[#c93808]'
    : isFresh
      ? 'bg-[#03A601] text-white hover:bg-[#028a01]'
      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setToast('Copy failed — please copy manually.');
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
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy();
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
              ? 'bg-emerald-500/20 text-emerald-300'
              : r.status === 'completed'
                ? 'bg-sky-500/20 text-sky-300'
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
        setToast(`Exported ${selected.length} referral record(s).`);
      },
    },
    {
      id: 'remove',
      label: 'Archive Selected',
      destructive: true,
      confirmTitle: 'Archive selected referrals?',
      confirmDescription: 'Archived referral entries will be hidden from your local referral list.',
      onAction: (selected) => {
        const ids = new Set(selected.map((s) => s.id));
        const next = records.filter((r) => !ids.has(r.id));
        setRecords(next);
        try {
          window.localStorage.setItem('qrdine_referral_records_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        setToast(`Archived ${selected.length} referral record(s).`);
      },
    },
  ];

  return (
    <div className="ct-shell min-h-screen pb-16">
      <CustomerTopBar title="Referrals & Affiliate" backHref="/" theme={theme} />

      <main className="mx-auto max-w-[920px] space-y-6 px-4 pt-6 sm:px-5">
        {toast && (
          <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-[13px] font-semibold">
            {toast}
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
            <TierProgressCard tier="silver" points={totalEarned + 500} lightSurface={lightSurface} />
          </div>
        </section>

        {/* Reusable Data Table with Filtering & Bulk Actions */}
        <section className="space-y-3">
          <h2 className="text-[18px] font-bold">Referral & Commission Activity</h2>
          <ReusableDataTable
            rows={records}
            getRowId={(r) => r.id}
            columns={columns}
            searchPlaceholder="Search friend or restaurant…"
            searchText={(r) => `${r.inviteeName} ${r.restaurantName} ${r.codeUsed}`}
            facets={facets}
            bulkActions={bulkActions}
            loading={loading}
            lightSurface={lightSurface}
          />
        </section>
      </main>
    </div>
  );
}
