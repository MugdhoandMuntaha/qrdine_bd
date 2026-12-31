'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CheckSquare,
  Filter,
  Search,
  Square,
  X,
} from 'lucide-react';
import { useDebounce } from '@/lib/hooks';
import { TableSkeleton } from '@/components/Skeletons';
import { ConfirmDestructiveModal } from '@/components/ConfirmDestructiveModal';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export interface DataTableFilterOption {
  value: string;
  label: string;
}

export interface DataTableFilterFacet<T> {
  key: string;
  label: string;
  options: DataTableFilterOption[];
  matches: (row: T, selectedValue: string) => boolean;
}

export interface BulkActionItem<T> {
  id: string;
  label: string;
  destructive?: boolean;
  confirmTitle?: string;
  confirmDescription?: string;
  onAction: (selectedRows: T[]) => void | Promise<void>;
}

export function ReusableDataTable<T>({
  rows,
  getRowId,
  columns,
  searchPlaceholder = 'Search records…',
  searchText,
  facets = [],
  bulkActions = [],
  loading = false,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try clearing your search or filter selections.',
  pageSize = 8,
  lightSurface = false,
}: {
  rows: T[];
  getRowId: (row: T) => string;
  columns: DataTableColumn<T>[];
  searchPlaceholder?: string;
  searchText?: (row: T) => string;
  facets?: DataTableFilterFacet<T>[];
  bulkActions?: BulkActionItem<T>[];
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  pageSize?: number;
  lightSurface?: boolean;
}) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 240);
  const [facetValues, setFacetValues] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pendingDestructive, setPendingDestructive] = useState<BulkActionItem<T> | null>(null);

  const activeFilterCount = useMemo(
    () => Object.values(facetValues).filter((v) => v && v !== 'all').length + (debouncedQuery.trim() ? 1 : 0),
    [facetValues, debouncedQuery]
  );

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && searchText && !searchText(row).toLowerCase().includes(q)) {
        return false;
      }
      for (const facet of facets) {
        const val = facetValues[facet.key];
        if (val && val !== 'all' && !facet.matches(row, val)) {
          return false;
        }
      }
      return true;
    });
  }, [rows, debouncedQuery, searchText, facets, facetValues]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const getVal = col.sortValue;
    return [...filtered].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      if (av === bv) return 0;
      const cmp = av > bv ? 1 : -1;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize]
  );

  const allVisibleSelected =
    paged.length > 0 && paged.every((r) => selectedIds.has(getRowId(r)));

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        paged.forEach((r) => next.delete(getRowId(r)));
      } else {
        paged.forEach((r) => next.add(getRowId(r)));
      }
      return next;
    });
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRows = useMemo(
    () => rows.filter((r) => selectedIds.has(getRowId(r))),
    [rows, selectedIds, getRowId]
  );

  const clearFilters = () => {
    setQuery('');
    setFacetValues({});
    setPage(1);
  };

  const surfaceCls = lightSurface
    ? 'border border-black/10 bg-white text-[#1C1C1C]'
    : 'border border-white/14 bg-[#530901]/80 text-white';

  const inputCls = lightSurface
    ? 'border border-black/15 bg-black/[0.03] text-[#1C1C1C] placeholder:text-black/45'
    : 'border border-white/18 bg-white/10 text-white placeholder:text-white/50';

  if (loading) {
    return <TableSkeleton rows={5} />;
  }

  return (
    <div className={`space-y-4 rounded-[24px] p-4 sm:p-5 ${surfaceCls}`}>
      {/* Search & Advanced Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-55" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={searchPlaceholder}
            className={`min-h-[44px] w-full rounded-xl pl-10 pr-4 text-[13.5px] focus:outline-none ${inputCls}`}
          />
        </div>

        {facets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[12px] font-semibold opacity-70">
              <Filter className="h-3.5 w-3.5" />
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}:
            </span>
            {facets.map((facet) => (
              <select
                key={facet.key}
                aria-label={facet.label}
                value={facetValues[facet.key] || 'all'}
                onChange={(e) => {
                  setFacetValues((prev) => ({ ...prev, [facet.key]: e.target.value }));
                  setPage(1);
                }}
                className={`min-h-[40px] rounded-xl px-3 text-[12.5px] font-semibold focus:outline-none ${inputCls}`}
              >
                <option value="all" className="text-black">
                  {facet.label}: All
                </option>
                {facet.options.map((opt) => (
                  <option key={opt.value} value={opt.value} className="text-black">
                    {opt.label}
                  </option>
                ))}
              </select>
            ))}

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-current/15 px-3 text-[12px] font-semibold opacity-80 transition hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bulk Action Bar */}
      {bulkActions.length > 0 && selectedRows.length > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 ${
            lightSurface ? 'bg-black/[0.05]' : 'bg-[#FF943B]/20 border border-[#FF943B]/35'
          }`}
        >
          <span className="text-[13px] font-bold">
            {selectedRows.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {bulkActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  if (act.destructive) {
                    setPendingDestructive(act);
                  } else {
                    void act.onAction(selectedRows);
                  }
                }}
                className={`min-h-[36px] rounded-xl px-3.5 text-[12.5px] font-bold transition ${
                  act.destructive
                    ? 'bg-red-600 text-white hover:bg-red-500'
                    : lightSurface
                      ? 'bg-[#1C1C1C] text-white hover:opacity-90'
                      : 'bg-[#FF943B] text-black hover:bg-[#FFA65C]'
                }`}
              >
                {act.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="min-h-[36px] rounded-xl px-2.5 text-[12px] font-semibold opacity-75 hover:opacity-100"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {paged.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-current/20 px-4 py-10 text-center">
          <p className="text-[15px] font-bold">{emptyTitle}</p>
          <p className="mt-1 text-[13px] opacity-70">{emptyDescription}</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-current/15 text-[12px] font-bold uppercase tracking-[0.04em] opacity-70">
                  {bulkActions.length > 0 && (
                    <th className="w-10 py-3 pr-2">
                      <button
                        type="button"
                        onClick={toggleSelectAllVisible}
                        aria-label="Select all visible rows"
                        className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/10"
                      >
                        {allVisibleSelected ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>
                    </th>
                  )}
                  {columns.map((col) => (
                    <th key={col.key} className={`py-3 pr-4 ${col.className || ''}`}>
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (sortKey === col.key) {
                              setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                            } else {
                              setSortKey(col.key);
                              setSortDir('desc');
                            }
                          }}
                          className="inline-flex items-center gap-1 hover:opacity-100"
                        >
                          <span>{col.header}</span>
                          <ArrowUpDown className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-current/10">
                {paged.map((row) => {
                  const id = getRowId(row);
                  const checked = selectedIds.has(id);
                  return (
                    <tr
                      key={id}
                      className={`transition ${checked ? 'bg-black/[0.06]' : 'hover:bg-black/[0.03]'}`}
                    >
                      {bulkActions.length > 0 && (
                        <td className="py-3 pr-2">
                          <button
                            type="button"
                            onClick={() => toggleRow(id)}
                            aria-label={`Select row ${id}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/10"
                          >
                            {checked ? (
                              <CheckSquare className="h-4 w-4" />
                            ) : (
                              <Square className="h-4 w-4 opacity-60" />
                            )}
                          </button>
                        </td>
                      )}
                      {columns.map((col) => (
                        <td key={col.key} className={`py-3 pr-4 ${col.className || ''}`}>
                          {col.render(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {paged.map((row) => {
              const id = getRowId(row);
              const checked = selectedIds.has(id);
              return (
                <div
                  key={id}
                  className={`rounded-2xl border border-current/12 p-3.5 ${
                    checked ? 'ring-2 ring-[#FF943B]' : ''
                  }`}
                >
                  {bulkActions.length > 0 && (
                    <div className="mb-2 flex items-center justify-between border-b border-current/10 pb-2">
                      <button
                        type="button"
                        onClick={() => toggleRow(id)}
                        className="inline-flex items-center gap-2 text-[12px] font-semibold"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4 opacity-60" />
                        )}
                        <span>Select</span>
                      </button>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {columns.map((col) => (
                      <div key={col.key} className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="text-[11.5px] font-semibold opacity-65">{col.header}</span>
                        <div className="text-right">{col.render(row)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-[12.5px]">
              <span className="opacity-70">
                Page {safePage} of {totalPages} ({sorted.length} items)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="min-h-[36px] rounded-xl border border-current/15 px-3 font-semibold disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[36px] rounded-xl border border-current/15 px-3 font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDestructiveModal
        open={Boolean(pendingDestructive)}
        title={pendingDestructive?.confirmTitle || 'Confirm bulk action'}
        description={
          pendingDestructive?.confirmDescription ||
          `This will affect ${selectedRows.length} selected item(s). This action cannot be undone.`
        }
        confirmLabel={pendingDestructive?.label || 'Confirm'}
        onCancel={() => setPendingDestructive(null)}
        onConfirm={async () => {
          if (!pendingDestructive) return;
          const act = pendingDestructive;
          setPendingDestructive(null);
          await act.onAction(selectedRows);
          setSelectedIds(new Set());
        }}
      />
    </div>
  );
}
