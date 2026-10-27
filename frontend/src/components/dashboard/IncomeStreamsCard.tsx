import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  TrendingUp,
  Briefcase,
  ArrowUpRight,
  Sparkles,
  PieChart,
  Calendar,
  Wallet,
  Coins,
} from "lucide-react";
import { apiClient } from "@/api/client";
import { usePeriodStore } from "@/store/usePeriodStore";
import { formatKToman } from "@/utils/jalali";
import { CategoryBreakdownResponse, TopExpensesResponse, OverviewAnalytics } from "@/types";

export const IncomeStreamsCard: React.FC = () => {
  const { selectedPeriod, selectedRange } = usePeriodStore();

  const queryParams = {
    period: selectedRange ? undefined : selectedPeriod,
    range: selectedRange || undefined,
  };

  // Fetch categorical income breakdown
  const { data: incomeBreakdown, isLoading: isBreakdownLoading } = useQuery<CategoryBreakdownResponse>({
    queryKey: ["analytics", "income-breakdown", selectedPeriod, selectedRange],
    queryFn: async () => {
      const res = await apiClient.get<CategoryBreakdownResponse>("/analytics/category-breakdown", {
        params: { ...queryParams, type: "income" },
      });
      return res.data;
    },
  });

  // Fetch top income transactions
  const { data: topIncomes, isLoading: isTopIncomesLoading } = useQuery<TopExpensesResponse>({
    queryKey: ["analytics", "top-incomes", selectedPeriod, selectedRange],
    queryFn: async () => {
      const res = await apiClient.get<TopExpensesResponse>("/analytics/top-expenses", {
        params: { ...queryParams, limit: 4, type: "income" },
      });
      return res.data;
    },
  });

  // Fetch overview metrics
  const { data: overview } = useQuery<OverviewAnalytics>({
    queryKey: ["analytics", "overview", selectedPeriod, selectedRange],
    queryFn: async () => {
      const res = await apiClient.get<OverviewAnalytics>("/analytics/overview", {
        params: queryParams,
      });
      return res.data;
    },
  });

  const totalInflow = parseFloat(overview?.total_income || "0");
  const totalDays = overview?.days_elapsed || 1;
  const dailyIncomeRate = totalDays > 0 ? (totalInflow / totalDays).toFixed(2) : "0.00";
  const items = incomeBreakdown?.breakdown || [];
  const topList = topIncomes?.expenses || [];

  return (
    <div className="p-5 rounded-2xl bg-dark-surface border border-dark-border shadow-xl space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-dark-border/60">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-inflow/15 border border-inflow/30 flex items-center justify-center text-inflow shadow-[0_0_12px_rgba(16,185,129,0.25)]">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Income Intelligence & Streams</span>
              <span className="px-2 py-0.5 rounded-full bg-inflow/10 text-inflow text-[10px] font-bold border border-inflow/20">
                Inflow Dynamics
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Categorical inflow distribution, revenue streams & velocity
            </p>
          </div>
        </div>

        {/* Quick KPI Badge */}
        <div className="flex items-center gap-2 self-start sm:self-auto bg-dark-bg/80 px-3 py-1.5 rounded-xl border border-dark-border">
          <div className="text-right">
            <div className="text-[10px] text-slate-400">Total Inflow</div>
            <div className="font-mono text-sm font-bold text-inflow">
              +{formatKToman(totalInflow)} <span className="text-[10px] text-slate-500 font-sans">k-T</span>
            </div>
          </div>
        </div>
      </div>

      {/* Metric Tiles Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Metric 1: Total Earnings */}
        <div className="p-3.5 rounded-xl bg-dark-bg/60 border border-dark-border/70 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 block font-medium">Accumulated Inflow</span>
            <span className="font-mono text-base font-extrabold text-white mt-0.5 block">
              {formatKToman(totalInflow)}{" "}
              <span className="text-xs font-sans text-slate-400">k-Toman</span>
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-inflow/10 text-inflow flex items-center justify-center">
            <Coins className="w-4 h-4" />
          </div>
        </div>

        {/* Metric 2: Daily Income Pace */}
        <div className="p-3.5 rounded-xl bg-dark-bg/60 border border-dark-border/70 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 block font-medium">Daily Inflow Pace</span>
            <span className="font-mono text-base font-extrabold text-cyan-400 mt-0.5 block">
              {formatKToman(dailyIncomeRate)}{" "}
              <span className="text-xs font-sans text-slate-400">k-T / day</span>
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-cyan-500/10 text-cyan-400 flex items-center justify-center">
            <Calendar className="w-4 h-4" />
          </div>
        </div>

        {/* Metric 3: Active Income Channels */}
        <div className="p-3.5 rounded-xl bg-dark-bg/60 border border-dark-border/70 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 block font-medium">Income Sources</span>
            <span className="font-mono text-base font-extrabold text-brand mt-0.5 block">
              {items.length}{" "}
              <span className="text-xs font-sans text-slate-400">active streams</span>
            </span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-brand/10 text-brand flex items-center justify-center">
            <Briefcase className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Main Content 2-Column Split: Categorical Breakdown vs Top Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
        {/* Left Column: Categorical Distribution Bars (7 cols) */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <PieChart className="w-3.5 h-3.5 text-inflow" />
              <span>Income Streams Breakdown</span>
            </h4>
            <span className="text-[11px] text-slate-500">Proportional share</span>
          </div>

          {isBreakdownLoading ? (
            <div className="py-8 flex justify-center text-xs text-slate-500">
              Analyzing revenue streams...
            </div>
          ) : items.length === 0 ? (
            <div className="p-6 rounded-xl bg-dark-bg/40 border border-dashed border-dark-border text-center text-xs text-slate-400">
              No income logged for this period yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((cat) => (
                <div
                  key={cat.category_id}
                  className="p-3 rounded-xl bg-dark-bg/70 border border-dark-border/60 hover:border-dark-border transition-all"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color_hex || "#10B981" }}
                      />
                      <span className="font-semibold text-white">{cat.category_name}</span>
                      <span className="text-[10px] text-slate-500">
                        ({cat.transaction_count} tx)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-white">
                        {formatKToman(cat.total_amount)} k-T
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-white/5 text-slate-300">
                        {cat.percentage}%
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-1.5 bg-dark-border/60 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(2, cat.percentage))}%`,
                        backgroundColor: cat.color_hex || "#10B981",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Top Income Entries (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Top Inflow Transactions</span>
            </h4>
            <span className="text-[11px] text-slate-500">Largest single deposits</span>
          </div>

          {isTopIncomesLoading ? (
            <div className="py-8 flex justify-center text-xs text-slate-500">
              Loading top deposits...
            </div>
          ) : topList.length === 0 ? (
            <div className="p-6 rounded-xl bg-dark-bg/40 border border-dashed border-dark-border text-center text-xs text-slate-400">
              No individual income transactions found.
            </div>
          ) : (
            <div className="space-y-2">
              {topList.map((tx) => (
                <div
                  key={tx.id}
                  className="p-2.5 rounded-xl bg-dark-bg/70 border border-dark-border/60 flex items-center justify-between hover:border-dark-border transition-all"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-inflow/10 text-inflow flex items-center justify-center shrink-0">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {tx.description || tx.category_name}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span>{tx.category_name}</span>
                        <span>•</span>
                        <span className="flex items-center gap-0.5 text-slate-500">
                          <Wallet className="w-2.5 h-2.5" />
                          {tx.account_name}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 font-mono text-xs font-bold text-inflow pl-2">
                    +{formatKToman(tx.amount)} <span className="text-[10px] text-slate-500">k-T</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
