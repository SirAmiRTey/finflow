import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  User,
  Mail,
  Wallet,
  LogOut,
  ShieldCheck,
  Building2,
  Banknote,
  Smartphone,
} from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";
import { formatKToman } from "@/utils/jalali";

interface MobileProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MobileProfileModal: React.FC<MobileProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, accounts, totalLiquidity, logout } = useAuthStore();

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLogout = () => {
    onClose();
    logout();
  };

  const numericLiquidity = parseFloat(totalLiquidity || "0") || 0;

  const getAccountIcon = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes("mellat") || lower.includes("bank") || lower.includes("melli") || lower.includes("tejarat") || lower.includes("saman")) {
      return <Building2 className="w-4 h-4 text-brand" />;
    }
    if (lower.includes("cash") || lower.includes("wallet") || lower.includes("pocket")) {
      return <Banknote className="w-4 h-4 text-emerald-400" />;
    }
    if (lower.includes("blu") || lower.includes("blue") || lower.includes("card") || lower.includes("digi")) {
      return <Smartphone className="w-4 h-4 text-cyan-400" />;
    }
    return <Wallet className="w-4 h-4 text-slate-400" />;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-dark-surface border border-dark-border rounded-t-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Pull Handle Indicator */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto mt-3 mb-1 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-border/60">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-brand to-cyan-500 p-0.5 shadow-md shadow-brand/20 flex items-center justify-center">
              <div className="w-full h-full bg-dark-bg rounded-[14px] flex items-center justify-center text-white font-bold text-sm">
                {user?.full_name ? user.full_name.charAt(0).toUpperCase() : <User className="w-5 h-5 text-brand" />}
              </div>
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white tracking-tight truncate">
                {user?.full_name || "Account Profile"}
              </h3>
              <p className="text-xs text-slate-400 flex items-center gap-1.5 truncate">
                <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                <span className="truncate">{user?.email}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="w-8 h-8 rounded-xl bg-dark-bg/60 hover:bg-dark-hover border border-dark-border flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Total Liquidity Card */}
          <div className="p-4 rounded-2xl bg-dark-bg/90 border border-dark-border/80">
            <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
              Total Consolidated Liquidity
            </span>
            <div className="flex items-baseline gap-1.5 mt-1">
              <span className="text-2xl font-mono font-extrabold text-inflow tabular-nums">
                {formatKToman(totalLiquidity)}
              </span>
              <span className="text-xs font-sans text-slate-400">k-Toman</span>
            </div>
            {numericLiquidity > 0 && (
              <p className="text-[11px] font-mono text-slate-500 mt-1">
                ≈ {(numericLiquidity * 1000).toLocaleString()} Tomans
              </p>
            )}
          </div>

          {/* Connected Accounts Breakdown */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Connected Accounts ({accounts?.length || 0})
              </h4>
              <span className="text-[10px] text-slate-500 font-mono">Live Balance</span>
            </div>

            <div className="space-y-2">
              {accounts && accounts.length > 0 ? (
                accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-3 rounded-xl bg-dark-bg/60 border border-dark-border/60 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2 rounded-lg bg-dark-surface border border-dark-border/80 shrink-0">
                        {getAccountIcon(acc.name)}
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-white truncate block">
                          {acc.name}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {acc.is_default ? "Primary Account" : "Secondary Account"}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono font-bold text-white tabular-nums block">
                        {formatKToman(acc.current_balance)} <span className="text-[10px] text-slate-400 font-sans font-normal">k-T</span>
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-3 rounded-xl bg-dark-bg/40 text-center text-xs text-slate-500">
                  No accounts linked
                </div>
              )}
            </div>
          </div>

          {/* Privacy & Security Note */}
          <div className="p-3 rounded-xl bg-dark-bg/40 border border-dark-border/40 flex items-center gap-2.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-inflow shrink-0" />
            <span>FinFlow is private and self-hosted locally on your device.</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-5 border-t border-dark-border/60 bg-dark-bg/40 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-2">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3 px-4 rounded-xl bg-outflow/15 hover:bg-outflow/25 border border-outflow/30 text-outflow hover:text-white text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out of FinFlow</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-xl bg-dark-surface hover:bg-dark-hover border border-dark-border text-slate-300 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
