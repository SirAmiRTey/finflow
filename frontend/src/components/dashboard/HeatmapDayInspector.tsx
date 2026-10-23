import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Calendar, ArrowUpRight, ArrowDownRight, Clock, Scale } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { useHeatmapInspectStore } from "@/store/useHeatmapInspectStore";
import { usePeriodStore } from "@/store/usePeriodStore";
import { formatKToman } from "@/utils/jalali";
import { HeatmapDayResponse } from "@/types";

export const HeatmapDayInspector: React.FC = () => {
  const { isOpen, selectedDay, selectedDateStr, closeInspect } = useHeatmapInspectStore();
  const { selectedPeriod, selectedRange } = usePeriodStore();

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        closeInspect();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeInspect]);

  const { data, isLoading } = useQuery<HeatmapDayResponse>({
    queryKey: ["analytics", "heatmap-day", selectedPeriod, selectedRange, selectedDay, selectedDateStr],
    queryFn: async (): Promise<HeatmapDayResponse> => {
      const params = new URLSearchParams();
      params.append("day", String(selectedDay));
      if (selectedDateStr) params.append("date", selectedDateStr);
      if (selectedPeriod) params.append("period", selectedPeriod);
      if (selectedRange) params.append("range", selectedRange);

      const res = await apiClient.get<HeatmapDayResponse>(
        `/analytics/heatmap-day?${params.toString()}`
      );
      return res.data;
    },
    enabled: isOpen && selectedDay !== null,
  });

  if (!isOpen || selectedDay === null) return null;

  const netNum = parseFloat(data?.net_position || "0");
  const isNetPositive = netNum >= 0;

  return createPortal(
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm transition-opacity animate-fade-in"
        onClick={closeInspect}
        aria-hidden="true"
      />

      {/* Modal / Bottom Sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="heatmap-day-title"
        className="fixed inset-x-0 bottom-0 sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:inset-x-auto z-[100] w-full sm:w-[480px] max-h-[85dvh] rounded-t-3xl sm:rounded-2xl bg-[#131B2E]/95 backdrop-blur-md border sm:border border-dark-border shadow-2xl flex flex-col overflow-hidden animate-slide-up"
      >
        {/* Mobile drag handle */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto mt-2.5 sm:hidden" />

        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-dark-border/60 flex items-center justify-between gap-3">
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
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center shrink-0 border border-cyan-500/20 shadow-sm">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="heatmap-day-title"
                  className="text-base font-bold text-white tracking-tight truncate"
                >
                  {data.date_label}
                </h2>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums border ${
                      isNetPositive
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/25"
                        : "bg-rose-500/15 text-rose-400 border-rose-500/25"
                    }`}
                  >
                    <span>Net:</span>
                    <span>{isNetPositive ? `+${formatKToman(netNum)}` : formatKToman(netNum)}</span>
                    <span className="font-sans font-normal text-[9px]">k-T</span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {data.transaction_count} {data.transaction_count === 1 ? "activity" : "activities"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Close button */}
          <button
            type="button"
            onClick={closeInspect}
            aria-label="Close day inspector"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-dark-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {isLoading || !data ? (
            /* Loading Skeletons */
            <div className="space-y-4 animate-pulse">
              <div className="w-24 h-3 bg-slate-800 rounded" />
              <div className="h-16 bg-slate-800/40 rounded-xl" />
              <div className="h-16 bg-slate-800/40 rounded-xl" />
              <div className="w-24 h-3 bg-slate-800 rounded mt-4" />
              <div className="h-16 bg-slate-800/40 rounded-xl" />
            </div>
          ) : data.transaction_count === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-dark-border p-6">
              <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-slate-500 mb-2">
                <Calendar className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-300">No activity recorded</p>
              <p className="text-[11px] text-slate-500 max-w-xs mt-0.5">
                No income or expense transactions on this day.
              </p>
            </div>
          ) : (
            <>
              {/* Inflows Section (visible only if incomes exist) */}
              {data.inflows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Inflows ({data.inflows.length})
                    </span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      +{formatKToman(data.total_income)} <span className="font-sans font-normal text-[10px] text-slate-400">k-T</span>
                    </span>
                  </div>

                  <div className="space-y-2">
                    {data.inflows.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-dark-surface/80 border border-emerald-500/20 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${item.category_color}20`,
                              color: item.category_color,
                            }}
                          >
                            <CategoryIcon name={item.category_icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {item.description || item.category_name}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                              <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300">
                                {item.category_name}
                              </span>
                              <span className="flex items-center gap-1 font-mono">
                                <Clock className="w-2.5 h-2.5 text-slate-500" />
                                {item.time}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-xs sm:text-sm text-inflow tabular-nums">
                            +{formatKToman(item.amount)}
                          </span>
                          <span className="text-[10px] text-slate-500 block font-sans">k-T</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Outflows Section */}
              {data.outflows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-outflow uppercase tracking-wider flex items-center gap-1.5">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      Outflows ({data.outflows.length})
                    </span>
                    <span className="font-mono font-bold text-outflow tabular-nums">
                      -{formatKToman(data.total_expense)} <span className="font-sans font-normal text-[10px] text-slate-400">k-T</span>
                    </span>
                  </div>

                  <div className="space-y-2">
                    {data.outflows.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-dark-surface/80 border border-dark-border/80 hover:border-slate-600 transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${item.category_color}20`,
                              color: item.category_color,
                            }}
                          >
                            <CategoryIcon name={item.category_icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {item.description || item.category_name}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                              <span className="px-1.5 py-0.2 rounded bg-slate-800 text-slate-300">
                                {item.category_name}
                              </span>
                              <span className="flex items-center gap-1 font-mono">
                                <Clock className="w-2.5 h-2.5 text-slate-500" />
                                {item.time}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-xs sm:text-sm text-outflow tabular-nums">
                            -{formatKToman(item.amount)}
                          </span>
                          <span className="text-[10px] text-slate-500 block font-sans">k-T</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Daily Summary Footer */}
        {data && (
          <div className="p-4 sm:p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-dark-surface border-t border-dark-border/80 space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-dark-bg/60 border border-dark-border/60">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">
                  Total Inflow
                </span>
                <span className="text-xs sm:text-sm font-bold font-mono text-emerald-400 tabular-nums">
                  {formatKToman(data.total_income)}
                </span>
              </div>

              <div className="p-2 rounded-xl bg-dark-bg/60 border border-dark-border/60">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">
                  Total Outflow
                </span>
                <span className="text-xs sm:text-sm font-bold font-mono text-outflow tabular-nums">
                  {formatKToman(data.total_expense)}
                </span>
              </div>

              <div className="p-2 rounded-xl bg-dark-bg/60 border border-dark-border/60">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium flex items-center justify-center gap-1">
                  <Scale className="w-3 h-3 text-slate-500" />
                  Net Position
                </span>
                <span
                  className={`text-xs sm:text-sm font-bold font-mono tabular-nums ${
                    isNetPositive ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {isNetPositive ? `+${formatKToman(netNum)}` : formatKToman(netNum)}
                </span>
              </div>
            </div>

            {/* Mobile Explicit Close Button */}
            <button
              type="button"
              onClick={closeInspect}
              className="w-full sm:hidden py-2.5 rounded-xl bg-dark-bg hover:bg-dark-hover border border-dark-border text-slate-200 text-xs font-semibold transition-colors active:scale-[0.98] cursor-pointer"
            >
              Done / Close Inspector
            </button>
          </div>
        )}
      </div>
    </>,
    document.body
  );
};
