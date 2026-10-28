import React from "react";
import { LayoutDashboard, Receipt, Scale, Plus, User } from "lucide-react";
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
      className="sm:hidden fixed bottom-0 inset-x-0 z-50 bg-[#0B0F17]/95 backdrop-blur-2xl border-t border-slate-800/80 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-1.5 select-none transition-transform"
    >
      {/* Subtle top neon ambient glow */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-brand/40 to-transparent pointer-events-none" />

      <div className="max-w-md mx-auto px-2 grid grid-cols-5 items-center">
        {/* Tab 1: Dashboard */}
        <button
          type="button"
          onClick={() => onViewChange("dashboard")}
          className="relative flex flex-col items-center justify-center py-1 rounded-xl transition-all duration-150 active:scale-95 cursor-pointer touch-manipulation group"
        >
          {currentView === "dashboard" && (
            <span className="absolute -top-1.5 w-8 h-[2.5px] bg-brand rounded-full shadow-[0_0_10px_#1f5fff]" />
          )}
          <div
            className={`p-1.5 rounded-xl transition-colors ${
              currentView === "dashboard"
                ? "text-brand bg-brand/10"
                : "text-slate-400 group-hover:text-slate-200"
            }`}
          >
            <LayoutDashboard
              className={`w-5 h-5 transition-transform ${
                currentView === "dashboard" ? "scale-105 stroke-[2.3]" : "stroke-[1.8]"
              }`}
            />
          </div>
          <span
            className={`text-[10px] tracking-tight transition-colors ${
              currentView === "dashboard" ? "font-bold text-white" : "font-medium text-slate-400"
            }`}
          >
            Dashboard
          </span>
        </button>

        {/* Tab 2: Ledger */}
        <button
          type="button"
          onClick={() => onViewChange("transactions")}
          className="relative flex flex-col items-center justify-center py-1 rounded-xl transition-all duration-150 active:scale-95 cursor-pointer touch-manipulation group"
        >
          {currentView === "transactions" && (
            <span className="absolute -top-1.5 w-8 h-[2.5px] bg-brand rounded-full shadow-[0_0_10px_#1f5fff]" />
          )}
          <div
            className={`p-1.5 rounded-xl transition-colors ${
              currentView === "transactions"
                ? "text-brand bg-brand/10"
                : "text-slate-400 group-hover:text-slate-200"
            }`}
          >
            <Receipt
              className={`w-5 h-5 transition-transform ${
                currentView === "transactions" ? "scale-105 stroke-[2.3]" : "stroke-[1.8]"
              }`}
            />
          </div>
          <span
            className={`text-[10px] tracking-tight transition-colors ${
              currentView === "transactions" ? "font-bold text-white" : "font-medium text-slate-400"
            }`}
          >
            Ledger
          </span>
        </button>

        {/* Center: Tactile Quick Entry Action Button */}
        <div className="flex flex-col items-center justify-center -mt-4">
          <button
            type="button"
            onClick={onOpenFastEntry}
            aria-label="New Transaction"
            className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand via-blue-600 to-cyan-400 text-white flex items-center justify-center shadow-[0_4px_18px_rgba(31,95,255,0.45)] border-2 border-[#0B0F17] active:scale-90 transition-all duration-150 cursor-pointer touch-manipulation hover:brightness-110"
          >
            <Plus className="w-6 h-6 stroke-[2.6]" />
          </button>
          <span className="text-[9px] font-bold text-slate-400 mt-0.5 tracking-tight">
            Add
          </span>
        </div>

        {/* Tab 4: Debts */}
        <button
          type="button"
          onClick={() => onViewChange("debts")}
          className="relative flex flex-col items-center justify-center py-1 rounded-xl transition-all duration-150 active:scale-95 cursor-pointer touch-manipulation group"
        >
          {currentView === "debts" && (
            <span className="absolute -top-1.5 w-8 h-[2.5px] bg-brand rounded-full shadow-[0_0_10px_#1f5fff]" />
          )}
          <div
            className={`p-1.5 rounded-xl transition-colors relative ${
              currentView === "debts"
                ? "text-brand bg-brand/10"
                : "text-slate-400 group-hover:text-slate-200"
            }`}
          >
            <Scale
              className={`w-5 h-5 transition-transform ${
                currentView === "debts" ? "scale-105 stroke-[2.3]" : "stroke-[1.8]"
              }`}
            />
            {hasOverdue && (
              <span className="absolute -top-1 -right-1 px-1.5 py-0.2 min-w-[16px] text-center rounded-full bg-outflow text-[9px] font-extrabold text-white shadow-[0_0_8px_rgba(255,77,106,0.8)] border border-dark-bg animate-pulse">
                {overdueCount}
              </span>
            )}
          </div>
          <span
            className={`text-[10px] tracking-tight transition-colors ${
              currentView === "debts" ? "font-bold text-white" : "font-medium text-slate-400"
            }`}
          >
            Debts
          </span>
        </button>

        {/* Tab 5: Profile */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="relative flex flex-col items-center justify-center py-1 rounded-xl transition-all duration-150 active:scale-95 cursor-pointer touch-manipulation group"
        >
          <div className="p-1.5 rounded-xl text-slate-400 group-hover:text-slate-200 transition-colors">
            <User className="w-5 h-5 stroke-[1.8] group-hover:scale-105 transition-transform" />
          </div>
          <span className="text-[10px] tracking-tight font-medium text-slate-400 group-hover:text-white transition-colors">
            Profile
          </span>
        </button>
      </div>
    </nav>
  );
};
