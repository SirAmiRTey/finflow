import React, { useState } from "react";
import { OverviewKPIs } from "@/components/dashboard/OverviewKPIs";
import { DebtSummaryCard } from "@/components/debts/DebtSummaryCard";
import { CashFlowSankey } from "@/components/dashboard/CashFlowSankey";
import { CumulativeBurnChart } from "@/components/dashboard/CumulativeBurnChart";
import { CategoryWaterfallDonut } from "@/components/dashboard/CategoryWaterfallDonut";
import { SpendingHeatmap } from "@/components/dashboard/SpendingHeatmap";
import { TopExpensesCard } from "@/components/dashboard/TopExpensesCard";
import { IncomeStreamsCard } from "@/components/dashboard/IncomeStreamsCard";
import { AdvancedIntelligencePanel } from "@/components/dashboard/AdvancedIntelligencePanel";
import { CategoryDrillDrawer } from "@/components/dashboard/CategoryDrillDrawer";
import { HeatmapDayInspector } from "@/components/dashboard/HeatmapDayInspector";
import { usePeriodStore } from "@/store/usePeriodStore";
import { getJalaliPeriodLabel } from "@/utils/jalali";
import { Activity, BarChart2, TrendingUp, Zap, Layers } from "lucide-react";

interface DashboardViewProps {
  onOpenFastEntry: () => void;
  onNavigateToDebts?: () => void;
  onOpenCreateDebt?: () => void;
}

type DashboardSubView = "overview" | "income" | "advanced" | "all";

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigateToDebts = () => {},
  onOpenCreateDebt = () => {},
}) => {
  const { selectedPeriod, selectedRange } = usePeriodStore();
  const [activeSubView, setActiveSubView] = useState<DashboardSubView>("overview");

  const periodLabel = selectedRange
    ? selectedRange === "all"
      ? "All Time"
      : `Last ${selectedRange.toUpperCase()}`
    : getJalaliPeriodLabel(selectedPeriod);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Executive KPI Banner (Always visible) */}
      <section aria-label="Executive Overview KPIs">
        <OverviewKPIs />
      </section>

      {/* Segmented Perspective Switcher */}
      <div className="flex items-center justify-between gap-3 overflow-x-auto pb-1 no-scrollbar scroll-smooth touch-pan-x">
        <div className="inline-flex p-1 bg-dark-surface/90 border border-dark-border/80 rounded-2xl shadow-lg backdrop-blur-md shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubView("overview")}
            className={`px-3 py-1.5 sm:px-3.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
              activeSubView === "overview"
                ? "bg-brand text-white shadow-md shadow-brand/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView("income")}
            className={`px-3 py-1.5 sm:px-3.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
              activeSubView === "income"
                ? "bg-inflow text-dark-bg font-extrabold shadow-md shadow-inflow/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Income Streams</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView("advanced")}
            className={`px-3 py-1.5 sm:px-3.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
              activeSubView === "advanced"
                ? "bg-gradient-to-r from-brand to-cyan-500 text-white shadow-md shadow-cyan-500/30"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Advanced Panel</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView("all")}
            className={`px-3 py-1.5 sm:px-3.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
              activeSubView === "all"
                ? "bg-white/10 text-white border border-white/20"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Full Spectrum</span>
          </button>
        </div>

        <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
          {periodLabel}
        </span>
      </div>

      {/* Perspective 1: Income Streams View */}
      {(activeSubView === "income" || activeSubView === "all") && (
        <section aria-label="Income Intelligence Section">
          <IncomeStreamsCard />
        </section>
      )}

      {/* Perspective 2: Advanced Intelligence Panel */}
      {(activeSubView === "advanced" || activeSubView === "all") && (
        <section aria-label="Advanced Financial Intelligence Panel">
          <AdvancedIntelligencePanel />
        </section>
      )}

      {/* Perspective 3: Main Overview Sections */}
      {(activeSubView === "overview" || activeSubView === "all") && (
        <>
          {/* Debts & Credits Summary Card */}
          <section aria-label="Debts and Receivables Overview">
            <DebtSummaryCard
              onNavigateToDebts={onNavigateToDebts}
              onOpenCreateModal={onOpenCreateDebt}
            />
          </section>

          {/* Main Flow Section: Cash Flow Sankey Flow */}
          <section aria-label="Cash Flow Channels">
            <CashFlowSankey />
          </section>

          {/* Trajectory & Allocation Grid (2 columns on lg screens) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6" aria-label="Spend Analytics Grid">
            {/* Cumulative Burn Trajectory (7 cols) */}
            <div className="lg:col-span-7">
              <CumulativeBurnChart />
            </div>

            {/* Category Waterfall Donut & Progress (5 cols) */}
            <div className="lg:col-span-5">
              <CategoryWaterfallDonut />
            </div>
          </section>

          {/* Monthly Rhythm & Outliers Grid */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6" aria-label="Calendar and Outlier Breakdown">
            {/* Daily Spending Heatmap (7 cols) */}
            <div className="lg:col-span-7">
              <SpendingHeatmap />
            </div>

            {/* Top Single Expenditures (5 cols) */}
            <div className="lg:col-span-5">
              <TopExpensesCard />
            </div>
          </section>
        </>
      )}

      {/* System Status Footer */}
      <footer className="pt-2 pb-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <Activity className="w-3.5 h-3.5 text-brand" />
        <span>
          Deep Analytics Engine active for {periodLabel} • Jalali time-series indexed
        </span>
      </footer>

      {/* Drill-down drawers and inspectors */}
      <CategoryDrillDrawer />
      <HeatmapDayInspector />
    </div>
  );
};
