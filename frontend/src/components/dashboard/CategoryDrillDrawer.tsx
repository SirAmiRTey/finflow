import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Flame, Receipt, Wallet, Layers, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { useCategoryDrillStore } from "@/store/useCategoryDrillStore";
import { usePeriodStore } from "@/store/usePeriodStore";
import { formatJalaliDate, formatKToman, getJalaliPeriodLabel } from "@/utils/jalali";
import { CategoryDrillResponse } from "@/types";

export const CategoryDrillDrawer: React.FC = () => {
  const { isOpen, categoryId, close } = useCategoryDrillStore();
  const { selectedPeriod, selectedRange } = usePeriodStore();

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, close]);

  const { data, isLoading } = useQuery<CategoryDrillResponse>({
    queryKey: ["analytics", "category-drill", categoryId, selectedPeriod, selectedRange],
    queryFn: async (): Promise<CategoryDrillResponse> => {
      const queryParam = selectedRange
        ? `category_id=${categoryId}&period=${selectedPeriod}&range=${selectedRange}`
        : `category_id=${categoryId}&period=${selectedPeriod}`;
      const res = await apiClient.get<CategoryDrillResponse>(
        `/analytics/category-drill?${queryParam}`
      );
      return res.data;
    },
    enabled: isOpen && !!categoryId,
  });

  if (!isOpen) return null;

  const periodLabel = selectedRange
    ? selectedRange === "all"
      ? "All Time"
      : `Last ${selectedRange.toUpperCase()}`
    : getJalaliPeriodLabel(selectedPeriod);

  return createPortal(
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm transition-opacity animate-fade-in"
        onClick={close}
        aria-hidden="true"
      />

      {/* Drawer Container: Full height viewport coverage */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drill-drawer-title"
        className="fixed inset-y-0 right-0 h-full max-sm:h-[100dvh] z-[100] w-full sm:w-[440px] bg-[#131B2E]/98 backdrop-blur-md border-l border-dark-border shadow-2xl flex flex-col overflow-hidden animate-slide-up"
      >
        {/* Mobile Pull Handle Indicator */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

        {/* Drawer Header with generous top padding */}
        <div className="p-5 pt-4 sm:p-6 sm:pt-8 border-b border-dark-border/60 flex items-center justify-between gap-3 shrink-0">
          {isLoading || !data ? (
            <div className="flex items-center gap-3 animate-pulse">
              <div className="w-10 h-10 rounded-xl bg-slate-800" />
              <div className="space-y-1.5">
                <div className="w-32 h-4 bg-slate-800 rounded" />
                <div className="w-20 h-3 bg-slate-800 rounded" />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-sm"
                style={{
                  backgroundColor: `${data.category.color_hex}20`,
                  color: data.category.color_hex,
                }}
              >
                <CategoryIcon name={data.category.icon} className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2
                    id="drill-drawer-title"
                    className="text-base font-bold text-white tracking-tight truncate"
                  >
                    {data.category.name}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                      data.category.type === "expense"
                        ? "bg-outflow/15 text-outflow border border-outflow/20"
                        : "bg-inflow/15 text-inflow border border-inflow/20"
                    }`}
                  >
                    {data.category.type}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Drill-down for <span className="text-slate-300 font-medium">{periodLabel}</span>
                </p>
              </div>
            </div>
          )}

          {/* Close button */}
          <button
            type="button"
            onClick={close}
            aria-label="Close drawer"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-dark-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
          {isLoading || !data ? (
            /* Loading Skeletons */
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-3 gap-3">
                <div className="h-20 bg-slate-800/60 rounded-xl" />
                <div className="h-20 bg-slate-800/60 rounded-xl" />
                <div className="h-20 bg-slate-800/60 rounded-xl" />
              </div>
              <div className="space-y-3 pt-2">
                <div className="w-28 h-4 bg-slate-800 rounded" />
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-16 bg-slate-800/40 rounded-xl" />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* KPI Cards Row */}
              <div className="grid grid-cols-3 gap-2.5">
                {/* Burn Velocity */}
                <div className="p-3 rounded-xl bg-dark-surface border border-dark-border/80 flex flex-col justify-between">
                  <div className="flex items-center gap-1.5 text-amber-400 mb-1">
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Burn Vel.
                    </span>
                  </div>
                  <div>
                    <span className="text-sm sm:text-base font-bold font-mono text-white tabular-nums block">
                      {formatKToman(data.burn_velocity)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans">k-T / day</span>
                  </div>
                </div>

                {/* Avg Ticket Size */}
                <div className="p-3 rounded-xl bg-dark-surface border border-dark-border/80 flex flex-col justify-between">
                  <div className="flex items-center gap-1.5 text-brand-light mb-1">
                    <Receipt className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Avg Ticket
                    </span>
                  </div>
                  <div>
                    <span className="text-sm sm:text-base font-bold font-mono text-white tabular-nums block">
                      {formatKToman(data.avg_ticket_size)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans">k-T / entry</span>
                  </div>
                </div>

                {/* Total Amount */}
                <div className="p-3 rounded-xl bg-dark-surface border border-dark-border/80 flex flex-col justify-between">
                  <div className="flex items-center gap-1.5 text-emerald-400 mb-1">
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      Total
                    </span>
                  </div>
                  <div>
                    <span className="text-sm sm:text-base font-bold font-mono text-white tabular-nums block">
                      {formatKToman(data.total_amount)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans">
                      {data.transaction_count} {data.transaction_count === 1 ? "tx" : "txs"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Itemized Transaction Ledger */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Itemized Ledger ({data.transactions.length})
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">
                    Ordered by latest
                  </span>
                </div>

                {data.transactions.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-dark-border p-6">
                    <div className="w-10 h-10 rounded-xl bg-slate-800/80 flex items-center justify-center text-slate-500 mb-2">
                      <Receipt className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold text-slate-300">No recorded entries</p>
                    <p className="text-[11px] text-slate-500 max-w-xs mt-0.5">
                      No transactions in this category for {periodLabel}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.transactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="p-3 rounded-xl bg-dark-surface/80 border border-dark-border/70 hover:border-slate-600 transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-100 truncate">
                            {tx.description || "Unspecified entry"}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300">
                              {formatJalaliDate(tx.transaction_date)}
                            </span>
                            <span className="flex items-center gap-1 truncate text-slate-400 text-[10px]">
                              <Wallet className="w-3 h-3 text-slate-500 shrink-0" />
                              <span className="truncate">{tx.account_name}</span>
                            </span>
                          </div>
                        </div>

                        {/* Amount */}
                        <div className="text-right shrink-0">
                          <div
                            className={`flex items-center justify-end gap-1 font-mono font-bold text-xs sm:text-sm tabular-nums ${
                              data.category.type === "expense" ? "text-outflow" : "text-inflow"
                            }`}
                          >
                            {data.category.type === "expense" ? (
                              <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{formatKToman(tx.amount)}</span>
                          </div>
                          <span className="text-[10px] text-slate-500 font-sans block">k-Toman</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {/* Mobile Bottom Dismiss Button */}
                <div className="sm:hidden pt-4 pb-2">
                  <button
                    type="button"
                    onClick={close}
                    className="w-full py-3 px-4 rounded-xl bg-dark-surface hover:bg-dark-hover border border-dark-border text-white text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95"
                  >
                    <X className="w-4 h-4 text-slate-400" />
                    <span>Done / Close Drawer</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>,
    document.body
  );
};
