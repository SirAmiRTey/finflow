import React from "react";
import { BarChart3, Receipt, Scale, Plus, User } from "lucide-react";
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

  return (
    <nav
      aria-label="Mobile Navigation"
      className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-dark-bg/95 backdrop-blur-xl border-t border-dark-border/80 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl"
    >
      <div className="grid grid-cols-5 items-center justify-items-center max-w-md mx-auto">
        {/* Tab 1: Dashboard */}
        <button
          type="button"
          onClick={() => onViewChange("dashboard")}
          className={`flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all active:scale-95 cursor-pointer ${
            currentView === "dashboard"
              ? "text-brand font-bold"
              : "text-slate-400 hover:text-slate-200 font-medium"
          }`}
        >
          <div className="relative">
            <BarChart3 className="w-5 h-5" />
            {currentView === "dashboard" && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-brand" />
            )}
          </div>
          <span className="text-[10px] mt-1 tracking-tight">Dashboard</span>
        </button>

        {/* Tab 2: Ledger / History */}
        <button
          type="button"
          onClick={() => onViewChange("transactions")}
          className={`flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all active:scale-95 cursor-pointer ${
            currentView === "transactions"
              ? "text-brand font-bold"
              : "text-slate-400 hover:text-slate-200 font-medium"
          }`}
        >
          <div className="relative">
            <Receipt className="w-5 h-5" />
            {currentView === "transactions" && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-brand" />
            )}
          </div>
          <span className="text-[10px] mt-1 tracking-tight">Ledger</span>
        </button>

        {/* Center: Elevated Fast-Entry Button */}
        <div className="flex flex-col items-center justify-center -mt-5">
          <button
            type="button"
            onClick={onOpenFastEntry}
            aria-label="Quick Fast Entry"
            className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-brand via-blue-600 to-cyan-400 text-white flex items-center justify-center shadow-lg shadow-brand/40 border-2 border-dark-bg active:scale-90 transition-transform cursor-pointer"
          >
            <Plus className="w-7 h-7 stroke-[2.5]" />
          </button>
          <span className="text-[9px] font-bold text-slate-300 mt-1">Entry</span>
        </div>

        {/* Tab 4: Debts & Loans */}
        <button
          type="button"
          onClick={() => onViewChange("debts")}
          className={`flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all active:scale-95 cursor-pointer relative ${
            currentView === "debts"
              ? "text-brand font-bold"
              : "text-slate-400 hover:text-slate-200 font-medium"
          }`}
        >
          <div className="relative">
            <Scale className="w-5 h-5" />
            {hasOverdue && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-outflow border-2 border-dark-bg animate-pulse" />
            )}
            {currentView === "debts" && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-brand" />
            )}
          </div>
          <span className="text-[10px] mt-1 tracking-tight">Debts</span>
        </button>

        {/* Tab 5: User Account / Profile */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex flex-col items-center justify-center w-full py-1 rounded-xl text-slate-400 hover:text-slate-200 font-medium transition-all active:scale-95 cursor-pointer"
        >
          <div className="relative">
            <User className="w-5 h-5" />
          </div>
          <span className="text-[10px] mt-1 tracking-tight">Profile</span>
        </button>
      </div>
    </nav>
  );
};
