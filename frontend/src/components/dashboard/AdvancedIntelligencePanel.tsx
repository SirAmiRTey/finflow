import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ShieldCheck,
  Zap,
  Activity,
  Gauge,
  Hourglass,
  Scale,
  Award,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { apiClient } from "@/api/client";
import { usePeriodStore } from "@/store/usePeriodStore";
import { formatKToman } from "@/utils/jalali";
import { OverviewAnalytics, DebtSummary } from "@/types";

export const AdvancedIntelligencePanel: React.FC = () => {
  const { selectedPeriod, selectedRange } = usePeriodStore();

  const queryParams = {
    period: selectedRange ? undefined : selectedPeriod,
    range: selectedRange || undefined,
  };

  const { data: overview, isLoading: isOverviewLoading } = useQuery<OverviewAnalytics>({
    queryKey: ["analytics", "overview", selectedPeriod, selectedRange],
    queryFn: async () => {
      const res = await apiClient.get<OverviewAnalytics>("/analytics/overview", {
        params: queryParams,
      });
      return res.data;
    },
  });

  const { data: debtSummary } = useQuery<DebtSummary>({
    queryKey: ["debts", "summary"],
    queryFn: async () => {
      const res = await apiClient.get<DebtSummary>("/debts/summary");
      return res.data;
    },
  });

  if (isOverviewLoading) {
    return (
      <div className="p-6 rounded-2xl bg-dark-surface border border-dark-border animate-pulse">
        <div className="h-6 w-48 bg-slate-800 rounded mb-4" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-24 bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-800 rounded-xl" />
          <div className="h-24 bg-slate-800 rounded-xl" />
        </div>
      </div>
    );
  }

  const income = parseFloat(overview?.total_income || "0");
  const expense = parseFloat(overview?.total_expense || "0");
  const savingsRate = overview?.savings_rate_percentage || 0;
  const liquidity = parseFloat(overview?.total_liquidity || "0");
  const dailyBurn = parseFloat(overview?.daily_burn_rate || "0");
  const runwayDays = overview?.runway_days || 0;

  const netDebt = parseFloat(debtSummary?.net_balance || "0");
  const overdueCount = debtSummary?.overdue_count || 0;

  // Compute Comprehensive Financial Health Score (0 - 100)
  // 1. Savings component (0 - 40 pts)
  const savingsScore = Math.min(40, Math.max(0, (savingsRate / 35) * 40));

  // 2. Runway component (0 - 35 pts): 180 days = full 35 pts
  const runwayScore = Math.min(35, Math.max(0, (runwayDays / 180) * 35));

  // 3. Debt resilience component (0 - 25 pts)
  let debtScore = 25;
  if (overdueCount > 0) debtScore -= Math.min(15, overdueCount * 5);
  if (netDebt < 0 && liquidity > 0) {
    const debtToLiquidityRatio = Math.abs(netDebt) / liquidity;
    if (debtToLiquidityRatio > 0.5) debtScore -= 10;
  }

  const overallHealthScore = Math.min(100, Math.max(10, Math.round(savingsScore + runwayScore + debtScore)));

  const getScoreBadge = (score: number) => {
    if (score >= 85) return { label: "Elite Resilience", color: "text-inflow bg-inflow/10 border-inflow/30" };
    if (score >= 70) return { label: "Strong & Healthy", color: "text-cyan-400 bg-cyan-400/10 border-cyan-400/30" };
    if (score >= 50) return { label: "Moderate Balance", color: "text-brand bg-brand/10 border-brand/30" };
    return { label: "Attention Needed", color: "text-amber-400 bg-amber-400/10 border-amber-400/30" };
  };

  const badge = getScoreBadge(overallHealthScore);

  // Inflow to Outflow Multiple
  const cashflowRatio = expense > 0 ? (income / expense).toFixed(2) : income > 0 ? "10.0+" : "1.00";
  const monthlyBurn = (dailyBurn * 30).toFixed(1);
  const runwayMonths = (runwayDays / 30).toFixed(1);

  return (
    <div className="p-5 rounded-2xl bg-gradient-to-b from-dark-surface to-dark-bg/95 border border-dark-border shadow-2xl space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-dark-border/60">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand to-cyan-500 border border-brand/40 flex items-center justify-center text-white shadow-[0_0_15px_rgba(31,95,255,0.35)]">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Advanced Financial Intelligence Panel</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.color}`}>
                {badge.label}
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Runway forecast, resilience index & cash flow momentum
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-dark-bg px-3 py-1.5 rounded-xl border border-dark-border self-start sm:self-auto font-mono">
          <Activity className="w-3.5 h-3.5 text-brand" />
          <span>Health Score: </span>
          <span className="font-bold text-white text-sm">{overallHealthScore}/100</span>
        </div>
      </div>

      {/* Hero 3-Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Financial Health Score Gauge */}
        <div className="p-4 rounded-xl bg-dark-bg/80 border border-dark-border/80 flex flex-col justify-between relative overflow-hidden group hover:border-brand/40 transition-colors">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-cyan-400" />
                <span>Resilience Index</span>
              </span>
              <span className="block text-[10px] text-slate-500 font-normal ml-5">Overall financial health</span>
            </div>
            <Award className="w-4 h-4 text-slate-500 group-hover:text-amber-400 transition-colors" />
          </div>

          <div className="my-3 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-extrabold text-white tracking-tight">
              {overallHealthScore}
            </span>
            <span className="text-xs font-semibold text-slate-400">/ 100</span>
          </div>

          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="w-full h-2 bg-dark-border rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700 bg-gradient-to-r from-brand via-cyan-400 to-inflow"
                style={{ width: `${overallHealthScore}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>Savings: {savingsScore.toFixed(0)}/40</span>
              <span>Runway: {runwayScore.toFixed(0)}/35</span>
              <span>Debt: {debtScore.toFixed(0)}/25</span>
            </div>
          </div>
        </div>

        {/* Card 2: Cash Runway & Burn Rate Forecast */}
        <div className="p-4 rounded-xl bg-dark-bg/80 border border-dark-border/80 flex flex-col justify-between hover:border-inflow/40 transition-colors">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Hourglass className="w-4 h-4 text-inflow" />
                <span>Runway & Burn Forecast</span>
              </span>
              <span className="block text-[10px] text-slate-500 font-normal ml-5">Projected cash survival</span>
            </div>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-inflow/10 text-inflow border border-inflow/20">
              {runwayMonths} Months
            </span>
          </div>

          <div className="my-3">
            <div className="font-mono text-2xl font-bold text-white">
              {runwayDays >= 999 ? "Indefinite" : `${runwayDays} Days`}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Burn rate:{" "}
              <strong className="text-slate-200 font-mono">
                {formatKToman(dailyBurn)} k-T/day
              </strong>{" "}
              (~{formatKToman(monthlyBurn)} k-T/mo)
            </p>
          </div>

          <div className="pt-2 border-t border-dark-border/50 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Total Liquid Reserves:</span>
            <span className="font-mono font-bold text-white">{formatKToman(liquidity)} k-T</span>
          </div>
        </div>

        {/* Card 3: Cash Flow Momentum & Multiplier */}
        <div className="p-4 rounded-xl bg-dark-bg/80 border border-dark-border/80 flex flex-col justify-between hover:border-cyan-500/40 transition-colors">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-brand" />
                <span>Cash Flow Multiplier</span>
              </span>
              <span className="block text-[10px] text-slate-500 font-normal ml-5">Inflow vs Outflow ratio</span>
            </div>
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 ${
                parseFloat(cashflowRatio) >= 1.0
                  ? "bg-inflow/10 text-inflow border border-inflow/20"
                  : "bg-outflow/10 text-outflow border border-outflow/20"
              }`}
            >
              {parseFloat(cashflowRatio) >= 1.0 ? (
                <ArrowUpRight className="w-3 h-3" />
              ) : (
                <ArrowDownRight className="w-3 h-3" />
              )}
              {cashflowRatio}x
            </span>
          </div>

          <div className="my-3">
            <div className="font-mono text-2xl font-bold text-white">
              {savingsRate}%{" "}
              <span className="text-xs font-sans text-slate-400 font-normal">
                Retained Savings
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {parseFloat(cashflowRatio) >= 1.0
                ? "Inflows safely outpace expenditures."
                : "Deficit detected: Expenses exceed active inflow."}
            </p>
          </div>

          <div className="pt-2 border-t border-dark-border/50 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Net Asset Position:</span>
            <span
              className={`font-mono font-bold ${
                netDebt >= 0 ? "text-inflow" : "text-amber-400"
              }`}
            >
              {netDebt >= 0 ? "+" : ""}
              {formatKToman(netDebt)} k-T (Debts)
            </span>
          </div>
        </div>
      </div>

      {/* Advanced Advisory Insights */}
      <div className="p-3.5 rounded-xl bg-dark-bg/60 border border-dark-border/70 flex items-start gap-3 text-xs">
        <ShieldCheck className="w-4 h-4 text-brand shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-bold text-white">Strategic Operating Insights:</div>
          <p className="text-slate-400 text-[11px] leading-relaxed">
            {runwayDays < 60 ? (
              <span className="text-amber-300">
                ⚠️ Cash runway is currently below 60 days. Prioritize replenishing liquid reserves or recovering outstanding receivables.
              </span>
            ) : savingsRate > 25 ? (
              <span>
                💡 Strong surplus trajectory ({savingsRate}% savings rate). Your liquid capital supports {runwayMonths} months of operation. Excess liquidity can be deployed into investments or productive assets.
              </span>
            ) : (
              <span>
                ℹ️ Operational cash flow is balanced. Maintaining consistent category tracking ensures accurate monthly burn forecasting.
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
