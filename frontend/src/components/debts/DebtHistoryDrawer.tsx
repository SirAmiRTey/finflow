import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  History,
  Trash2,
  Plus,
  Clock,
  CheckCircle2,
  Wallet,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { Account, Debt } from "@/types";
import { formatKToman, formatJalaliRelativeDue } from "@/utils/jalali";

interface DebtHistoryDrawerProps {
  isOpen: boolean;
  debt: Debt | null;
  onClose: () => void;
  onOpenRecordPayment: (debt: Debt, defaultMode?: "repayment" | "loan_increase") => void;
}

export const DebtHistoryDrawer: React.FC<DebtHistoryDrawerProps> = ({
  isOpen,
  debt,
  onClose,
  onOpenRecordPayment,
}) => {
  const queryClient = useQueryClient();

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Fetch accounts to resolve account names
  const { data: accounts } = useQuery<Account[]>({
    queryKey: ["accounts"],
    queryFn: async () => {
      const res = await apiClient.get<Account[]>("/accounts");
      return res.data;
    },
    enabled: isOpen,
  });

  const deletePaymentMutation = useMutation({
    mutationFn: async ({ debtId, paymentId }: { debtId: string; paymentId: string }) => {
      const res = await apiClient.delete<Debt>(`/debts/${debtId}/payments/${paymentId}`);
      return res.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["debts"] }),
        queryClient.invalidateQueries({ queryKey: ["accounts"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      await Promise.all([
        queryClient.refetchQueries({ queryKey: ["debts"] }),
        queryClient.refetchQueries({ queryKey: ["accounts"] }),
      ]);
    },
  });

  if (!isOpen || !debt) return null;

  const isLent = debt.type === "lent";
  const remaining = parseFloat(debt.remaining_amount);
  const total = parseFloat(debt.amount);
  const totalPaid = Math.max(0, total - remaining);
  const paidPct = total > 0 ? Math.min(100, Math.round((totalPaid / total) * 100)) : 0;
  const isSettled = debt.status === "settled" || remaining <= 0;
  const dueInfo = formatJalaliRelativeDue(debt.days_until_due, isSettled);

  const handleDeletePayment = (paymentId: string, amount: string, pType?: string) => {
    const isAddition = pType === "loan_increase";
    const msg = isAddition
      ? `Are you sure you want to void this loan addition (+${formatKToman(amount)} k-Toman)? The total debt and remaining balance will decrease accordingly.`
      : `Are you sure you want to void this payment record (-${formatKToman(amount)} k-Toman)? The amount will be added back to remaining balance.`;

    if (window.confirm(msg)) {
      deletePaymentMutation.mutate({ debtId: debt.id, paymentId });
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-end bg-black/80 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Settlement and transaction statement"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md h-[100dvh] bg-dark-surface border-l border-dark-border shadow-2xl flex flex-col animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Indicator */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto mt-2.5 sm:hidden" />

        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-border/80 bg-dark-bg/60">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm ${
                isLent
                  ? "bg-inflow/15 text-inflow border border-inflow/30"
                  : "bg-outflow/15 text-outflow border border-outflow/30"
              }`}
            >
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Account Statement & History
              </h3>
              <p className="text-[11px] text-slate-400">
                {debt.person_name} • {isLent ? "Receivable (They owe you)" : "Payable (You owe them)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-dark-surface hover:bg-dark-hover border border-dark-border flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Debt Summary Banner */}
          <div className="p-4 rounded-2xl bg-dark-bg/80 border border-dark-border space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] text-slate-400">Counterparty:</span>
                <div className="text-base font-bold text-white">{debt.person_name}</div>
              </div>
              <span className={`text-[10px] px-2.5 py-0.5 rounded-full border ${dueInfo.badgeClass}`}>
                {dueInfo.label}
              </span>
            </div>

            {/* Financial Figures */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-dark-border/60">
              <div>
                <div className="text-[10px] text-slate-400">Total Borrowed/Principal:</div>
                <div className="font-mono text-sm font-bold text-slate-200">
                  {formatKToman(debt.amount)} <span className="text-[10px] font-sans text-slate-400">k-T</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">Current Net Balance:</div>
                <div className={`font-mono text-base font-bold ${isSettled ? "text-inflow" : "text-white"}`}>
                  {formatKToman(debt.remaining_amount)} <span className="text-[10px] font-sans text-slate-400">k-T</span>
                </div>
              </div>
            </div>

            {/* Progress */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>Repayment Progress ({paidPct}%)</span>
                <span className="font-mono text-inflow">
                  {formatKToman(totalPaid)} k-T Settled
                </span>
              </div>
              <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-inflow transition-all duration-500"
                  style={{ width: `${paidPct}%` }}
                />
              </div>
            </div>

            {debt.description && (
              <div className="p-2.5 rounded-xl bg-dark-surface/60 border border-dark-border/60 text-xs text-slate-300">
                <span className="text-[10px] text-slate-500 block mb-0.5">Note on Record:</span>
                {debt.description}
              </div>
            )}
          </div>

          {/* Quick Action Buttons for both Repayment & Lending More */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRecordPayment(debt, "loan_increase");
              }}
              className="py-2.5 px-3 rounded-xl bg-brand/15 hover:bg-brand/25 border border-brand/30 text-brand text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>{isLent ? "Lend More" : "Borrow More"}</span>
            </button>

            <button
              type="button"
              disabled={isSettled}
              onClick={() => {
                onClose();
                onOpenRecordPayment(debt, "repayment");
              }}
              className="py-2.5 px-3 rounded-xl bg-inflow/15 hover:bg-inflow/25 border border-inflow/30 text-inflow text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSettled ? "Settled" : "Record Repayment"}</span>
            </button>
          </div>

          {/* Transactions Statement & Timeline */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-brand" />
                <span>Ledger Activity & History</span>
              </h4>
            </div>

            <div className="space-y-2 relative before:absolute before:inset-0 before:left-3 before:w-0.5 before:bg-dark-border">
              {/* Timeline Items */}
              {debt.payments && debt.payments.length > 0 ? (
                debt.payments.map((p) => {
                  const isAddition = p.type === "loan_increase";

                  return (
                    <div
                      key={p.id}
                      className="relative pl-7 p-3 rounded-xl bg-dark-bg/60 border border-dark-border/80 hover:border-slate-700 transition-all group"
                    >
                      {/* Timeline bullet */}
                      <div
                        className={`absolute left-2 top-4 w-2.5 h-2.5 rounded-full ring-4 ring-dark-surface ${
                          isAddition ? "bg-brand" : "bg-inflow"
                        }`}
                      />

                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`font-mono text-sm font-bold tabular-nums ${
                                isAddition ? "text-brand" : "text-inflow"
                              }`}
                            >
                              {isAddition ? "+" : "-"}
                              {formatKToman(p.amount)} k-Toman
                            </span>

                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded border font-semibold ${
                                isAddition
                                  ? "bg-brand/10 text-brand border-brand/30"
                                  : "bg-inflow/10 text-inflow border-inflow/30"
                              }`}
                            >
                              {isAddition
                                ? isLent
                                  ? "Lent More"
                                  : "Borrowed More"
                                : "Repayment"}
                            </span>

                            <span className="text-[10px] text-slate-400 font-mono">
                              ({p.j_payment_date})
                            </span>

                            {p.account_id && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-dark-surface border border-dark-border text-slate-300 flex items-center gap-1">
                                <Wallet className="w-2.5 h-2.5 text-slate-400" />
                                <span>
                                  {accounts?.find((a) => a.id === p.account_id)?.name || "Bank Account"}
                                </span>
                              </span>
                            )}
                          </div>

                          {p.notes && (
                            <p className="text-xs text-slate-300 mt-1">
                              {p.notes}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeletePayment(p.id, p.amount, p.type)}
                          title="Delete and void this transaction"
                          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-500 hover:text-outflow hover:bg-outflow/10 transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : null}

              {/* Initial Debt Creation at Origin */}
              <div className="relative pl-7 p-3 rounded-xl bg-dark-bg/40 border border-dark-border/60">
                <div className="absolute left-2 top-4 w-2.5 h-2.5 rounded-full bg-slate-500 ring-4 ring-dark-surface" />
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-slate-300">
                        Initial Principal: {formatKToman(debt.amount)} k-Toman
                      </span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        Opening
                      </span>
                      {debt.account_id && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-dark-surface border border-dark-border text-slate-300 flex items-center gap-1">
                          <Wallet className="w-2.5 h-2.5 text-slate-400" />
                          <span>
                            {accounts?.find((a) => a.id === debt.account_id)?.name || "Bank Account"}
                          </span>
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Opened: {debt.j_issue_date}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] border-t border-dark-border bg-dark-bg/90 backdrop-blur-md flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-dark-surface hover:bg-dark-hover border border-dark-border text-slate-200 hover:text-white text-xs font-bold transition-all shadow-md cursor-pointer active:scale-[0.98]"
          >
            Close Statement
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
