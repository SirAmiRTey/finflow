import React, { useState } from "react";
import { Calendar, Flame, TrendingUp } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { usePeriodStore } from "@/store/usePeriodStore";
import { useHeatmapInspectStore } from "@/store/useHeatmapInspectStore";
import { formatKToman, getJalaliPeriodLabel } from "@/utils/jalali";
import { HeatmapDayItem, HeatmapResponse } from "@/types";

export const SpendingHeatmap: React.FC = () => {
  const { selectedPeriod, selectedRange } = usePeriodStore();
  const { openInspect } = useHeatmapInspectStore();
  const [hoveredDay, setHoveredDay] = useState<HeatmapDayItem | null>(null);

  const { data, isLoading } = useQuery<HeatmapResponse>({
    queryKey: ["analytics", "heatmap", selectedPeriod, selectedRange],
    queryFn: async () => {
      const queryParam = selectedRange
        ? `period=${selectedPeriod}&range=${selectedRange}`
        : `period=${selectedPeriod}`;
      const res = await apiClient.get<HeatmapResponse>(`/analytics/heatmap?${queryParam}`);
      return res.data;
    },
  });

  const periodLabel = selectedRange
    ? selectedRange === "all"
      ? "All Time"
      : `Last ${selectedRange.toUpperCase()}`
    : getJalaliPeriodLabel(selectedPeriod);

  if (isLoading) {
    return (
      <div className="p-6 rounded-2xl bg-dark-surface border border-dark-border min-h-[260px] flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-brand/30 border-t-brand rounded-full animate-spin" />
        <p className="text-xs text-slate-400">Loading daily spend activity...</p>
      </div>
    );
  }

  const days = data?.days || [];
  const maxSpend = parseFloat(data?.max_daily_spend || "0");
  const daysWithSpend = days.filter((d) => parseFloat(d.amount) > 0).length;

  // Determine intensity color based on ratio of day spend to peak spend
  const getCellColor = (amountStr: string) => {
    const val = parseFloat(amountStr);
    if (!val || val === 0 || maxSpend === 0) {
      return "bg-[#162032] border-[#1E293B] text-slate-500 hover:border-slate-600";
    }
    const ratio = val / maxSpend;
    if (ratio < 0.25) {
      return "bg-emerald-950/70 border-emerald-800/60 text-emerald-400 hover:border-emerald-600";
    } else if (ratio < 0.55) {
      return "bg-emerald-700/80 border-emerald-600/80 text-white hover:border-emerald-400";
    } else if (ratio < 0.8) {
      return "bg-amber-600/80 border-amber-500/80 text-white shadow-sm shadow-amber-500/20 hover:border-amber-400";
    } else {
      return "bg-outflow border-red-500 text-white shadow-md shadow-outflow/30 hover:border-red-400";
    }
  };

  // Helper for mobile ultra-compact amount formatting to prevent cell clipping
  const formatCellAmount = (amountStr: string) => {
    const val = parseFloat(amountStr);
    if (!val || val === 0) return null;
    if (val >= 1000) {
      return (
        <>
          <span className="sm:hidden">{val >= 10000 ? `${Math.round(val / 1000)}m` : `${(val / 1000).toFixed(1)}k`}</span>
          <span className="hidden sm:inline">{formatKToman(amountStr)}</span>
        </>
      );
    }
    return <span>{Math.round(val)}</span>;
  };

  return (
    <div className="p-4 sm:p-6 rounded-2xl bg-dark-surface border border-dark-border relative overflow-hidden flex flex-col justify-between">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">Daily Spending Heatmap</h3>
            <p className="text-[11px] text-slate-400">
              Calendar intensity for {periodLabel} ({data?.total_days || 30} days)
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] text-slate-400 self-end sm:self-auto">
          <span>Zero</span>
          <div className="flex items-center gap-1">
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded bg-[#162032] border border-[#1E293B]" />
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded bg-emerald-950/70 border border-emerald-800/60" />
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded bg-emerald-700/80 border border-emerald-600/80" />
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded bg-amber-600/80 border border-amber-500/80" />
            <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded bg-outflow border border-red-500" />
          </div>
          <span>Peak</span>
        </div>
      </div>

      {/* Heatmap Grid */}
      <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-11 lg:grid-cols-16 gap-1.5 sm:gap-2 my-1">
        {days.map((d) => (
          <div
            key={d.day}
            onClick={() => openInspect(d.day, d.date_str)}
            onMouseEnter={() => setHoveredDay(d)}
            onMouseLeave={() => setHoveredDay(null)}
            role="button"
            tabIndex={0}
            title={`Inspect day ${d.day} (${d.date_label})`}
            className={`aspect-square rounded-xl border flex flex-col items-center justify-center p-0.5 sm:p-1 cursor-pointer active:scale-90 transition-all hover:scale-105 select-none ${getCellColor(
              d.amount
            )}`}
          >
            <span className="text-[10px] sm:text-xs font-mono tabular-nums font-bold leading-tight">
              {d.day}
            </span>
            {parseFloat(d.amount) > 0 && (
              <span className="text-[8px] sm:text-[10px] font-mono tabular-nums opacity-90 truncate max-w-full leading-none mt-0.5">
                {formatCellAmount(d.amount)}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Footer Info / Hovered Tooltip */}
      <div className="mt-3 pt-2.5 border-t border-dark-border/60 flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs gap-2 min-h-[32px]">
        {hoveredDay ? (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-white animate-fade-in font-mono tabular-nums">
            <span className="font-semibold text-cyan-400 font-sans">{hoveredDay.date_label}:</span>
            <span className="font-mono tabular-nums font-bold text-white">
              {formatKToman(hoveredDay.amount)} <span className="text-[10px] text-slate-400 font-sans font-normal">k-Toman</span>
            </span>
            <span className="text-slate-400 text-[11px] font-sans">
              ({hoveredDay.transaction_count} {hoveredDay.transaction_count === 1 ? "entry" : "entries"} • Tap to inspect)
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] text-slate-400">
            <span className="flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-brand" />
              <span>
                Active spending days: <strong className="text-white font-mono tabular-nums">{daysWithSpend}</strong> / {days.length}
              </span>
            </span>
            {maxSpend > 0 && (
              <span className="flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-outflow" />
                <span>
                  Peak day: <strong className="text-white font-mono tabular-nums">{formatKToman(maxSpend)} <span className="text-[10px] text-slate-400 font-sans font-normal">k-T</span></strong>
                </span>
              </span>
            )}
          </div>
        )}
        <span className="text-[10px] text-slate-500 hidden sm:inline">Tap day cell to inspect</span>
      </div>
    </div>
  );
};
