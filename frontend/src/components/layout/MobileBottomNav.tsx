import React from "react";
import { BarChart3, Receipt, Scale, Plus, User, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { DebtSummary } from "@/types";

interface MobileBottomNavProps {
  currentView: "dashboard" | "transactions" | "debts";
  onViewChange: (view: "dashboard" | "transactions" | "debts") => void;
  onOpenFastEntry: () => void;
  onOpenProfile: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onViewChange,
  onOpenFastEntry,
  onOpenProfile,
}) => {
  // Query debt summary to display overdue badge if applicable
  const { data: debtSummary } = useQuery<DebtSummary>({
    queryKey: ["debts", "summary"],
    queryFn: async () => {
      const res = await apiClient.get<DebtSummary>("/debts/summary");
      return res.data;
    },
  });

  const hasOverdue = debtSummary && debtSummary.overdue_count > 0;
  const overdueCount = debtSummary?.overdue_count || 0;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="sm:hidden fixed bottom-0 inset-x-0 z-40 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none"
    >
      {/* Floating Glassmorphic Dock Container */}
      <div className="pointer-events-auto max-w-md mx-auto bg-slate-900/90 backdrop-blur-2xl backdrop-saturate-150 border border-white/10 rounded-2xl shadow-[0_-8px_32px_rgba(0,0,0,0.65)] px-2 py-1.5 relative overflow-hidden">
        {/* Subtle Ambient Top Rim Glow */}
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-brand/40 to-transparent" />

        <div className="grid grid-cols-5 items-center justify-items-center relative z-10">
          {/* Tab 1: Dashboard */}
          <button
            type="button"
            onClick={() => onViewChange("dashboard")}
            className={`group flex flex-col items-center justify-center w-full min-h-[46px] py-1.5 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
              currentView === "dashboard"
                ? "bg-brand/15 text-brand border border-brand/30 shadow-[0_0_14px_rgba(31,95,255,0.25)]"
                : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
            }`}
          >
            <div className="relative">
              <BarChart3
                className={`w-5 h-5 transition-transform duration-200 ${
                  currentView === "dashboard" ? "scale-110 stroke-[2.4]" : "stroke-[1.8]"
                }`}
              />
              {currentView === "dashboard" && (
                <span className="absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#06b6d4]" />
              )}
            </div>
            <span
              className={`text-[10px] mt-1 font-semibold tracking-tight transition-colors ${
                currentView === "dashboard" ? "text-white" : "text-slate-400"
              }`}
            >
              Dashboard
            </span>
          </button>

          {/* Tab 2: Ledger / History */}
          <button
            type="button"
            onClick={() => onViewChange("transactions")}
            className={`group flex flex-col items-center justify-center w-full min-h-[46px] py-1.5 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer ${
              currentView === "transactions"
                ? "bg-brand/15 text-brand border border-brand/30 shadow-[0_0_14px_rgba(31,95,255,0.25)]"
                : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
            }`}
          >
            <div className="relative">
              <Receipt
                className={`w-5 h-5 transition-transform duration-200 ${
                  currentView === "transactions" ? "scale-110 stroke-[2.4]" : "stroke-[1.8]"
                }`}
              />
              {currentView === "transactions" && (
                <span className="absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full bg-brand shadow-[0_0_6px_#1f5fff]" />
              )}
            </div>
            <span
              className={`text-[10px] mt-1 font-semibold tracking-tight transition-colors ${
                currentView === "transactions" ? "text-white" : "text-slate-400"
              }`}
            >
              Ledger
            </span>
          </button>

          {/* Center: Vibrant Elevated Fast-Entry FAB */}
          <div className="flex flex-col items-center justify-center -mt-6">
            <button
              type="button"
              onClick={onOpenFastEntry}
              aria-label="Quick Fast Entry"
              className="relative group w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand via-blue-600 to-cyan-400 text-white flex items-center justify-center shadow-[0_0_24px_rgba(31,95,255,0.5)] border-2 border-dark-bg active:scale-90 transition-all duration-200 cursor-pointer hover:shadow-[0_0_30px_rgba(6,182,212,0.6)]"
            >
              {/* Pulsing ring animation */}
              <span className="absolute inset-0 rounded-2xl bg-brand/30 animate-ping opacity-25" />
              <Plus className="w-7 h-7 stroke-[2.6] transition-transform group-hover:rotate-90 duration-300" />
            </button>
            <span className="text-[9px] font-bold text-slate-300 mt-1 flex items-center gap-0.5">
              <Sparkles className="w-2.5 h-2.5 text-cyan-400" />
              <span>Entry</span>
            </span>
          </div>

          {/* Tab 4: Debts & Counterparty Accounts */}
          <button
            type="button"
            onClick={() => onViewChange("debts")}
            className={`group flex flex-col items-center justify-center w-full min-h-[46px] py-1.5 px-1 rounded-xl transition-all duration-200 active:scale-95 cursor-pointer relative ${
              currentView === "debts"
                ? "bg-brand/15 text-brand border border-brand/30 shadow-[0_0_14px_rgba(31,95,255,0.25)]"
                : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
            }`}
          >
            <div className="relative">
              <Scale
                className={`w-5 h-5 transition-transform duration-200 ${
                  currentView === "debts" ? "scale-110 stroke-[2.4]" : "stroke-[1.8]"
                }`}
              />
              {hasOverdue && (
                <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded-full bg-outflow text-[9px] font-bold text-white border border-dark-bg animate-pulse shadow-[0_0_8px_#f43f5e]">
                  {overdueCount}
                </span>
              )}
              {currentView === "debts" && !hasOverdue && (
                <span className="absolute -top-1 -right-1 w-1.5 h-1.5 rounded-full bg-inflow shadow-[0_0_6px_#10b981]" />
              )}
            </div>
            <span
              className={`text-[10px] mt-1 font-semibold tracking-tight transition-colors ${
                currentView === "debts" ? "text-white" : "text-slate-400"
              }`}
            >
              Debts
            </span>
          </button>

          {/* Tab 5: User Account / Profile */}
          <button
            type="button"
            onClick={onOpenProfile}
            className="group flex flex-col items-center justify-center w-full min-h-[46px] py-1.5 px-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 border border-transparent transition-all duration-200 active:scale-95 cursor-pointer"
          >
            <div className="relative">
              <User className="w-5 h-5 transition-transform duration-200 group-hover:scale-110 stroke-[1.8]" />
            </div>
            <span className="text-[10px] mt-1 font-semibold tracking-tight text-slate-400 group-hover:text-white transition-colors">
              Profile
            </span>
          </button>
        </div>
      </div>
    </nav>
  );
};
