import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  History,
  Trash2,
  Plus,
  Clock,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { Debt } from "@/types";
import { formatKToman, formatJalaliRelativeDue } from "@/utils/jalali";

interface DebtHistoryDrawerProps {
  isOpen: boolean;
  debt: Debt | null;
  onClose: () => void;
  onOpenRecordPayment: (debt: Debt) => void;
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

  const deletePaymentMutation = useMutation({
    mutationFn: async ({ debtId, paymentId }: { debtId: string; paymentId: string }) => {
      const res = await apiClient.delete<Debt>(`/debts/${debtId}/payments/${paymentId}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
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

  const handleDeletePayment = (paymentId: string, amount: string) => {
    if (
      window.confirm(
        `Are you sure you want to delete and void this payment record (${formatKToman(amount)} k-Toman)? The amount will be added back to remaining balance.`
      )
    ) {
      deletePaymentMutation.mutate({ debtId: debt.id, paymentId });
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-end bg-black/80 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Settlement and payment history"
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
                Settlement & Payment History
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

            {/* Financial Stats */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-dark-border/60">
              <div>
                <div className="text-[10px] text-slate-400">Original Principal:</div>
                <div className="font-mono text-sm font-bold text-slate-200">
                  {formatKToman(debt.amount)} <span className="text-[10px] font-sans text-slate-400">k-T</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">Remaining Balance:</div>
                <div className="font-mono text-base font-bold text-white">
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
                <span className="text-[10px] text-slate-500 block mb-0.5">Recorded Notes:</span>
                {debt.description}
              </div>
            )}
          </div>

          {/* Payments Timeline */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-brand" />
                <span>Payment Breakdown ({debt.payments?.length || 0})</span>
              </h4>
              {!isSettled && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRecordPayment(debt);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-inflow/15 hover:bg-inflow/25 border border-inflow/30 text-inflow text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                >
                  <Plus className="w-3 h-3" />
                  <span>Record Payment</span>
                </button>
              )}
            </div>

            {debt.payments && debt.payments.length > 0 ? (
              <div className="space-y-2 relative before:absolute before:inset-0 before:left-3 before:w-0.5 before:bg-dark-border">
                {debt.payments.map((p) => (
                  <div
                    key={p.id}
                    className="relative pl-7 p-3 rounded-xl bg-dark-bg/60 border border-dark-border/80 hover:border-slate-700 transition-all group"
                  >
                    {/* Timeline bullet */}
                    <div className="absolute left-2 top-4 w-2.5 h-2.5 rounded-full bg-inflow ring-4 ring-dark-surface" />

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-inflow tabular-nums">
                            +{formatKToman(p.amount)} k-Toman
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            ({p.j_payment_date})
                          </span>
                        </div>
                        {p.notes && (
                          <p className="text-xs text-slate-300 mt-1">
                            {p.notes}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeletePayment(p.id, p.amount)}
                        title="Delete and void this payment"
                        className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-500 hover:text-outflow hover:bg-outflow/10 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center rounded-2xl bg-dark-bg/40 border border-dark-border/60 text-slate-400 space-y-2">
                <History className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs">No payments recorded for this debt yet.</p>
                {!isSettled && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRecordPayment(debt);
                    }}
                    className="mt-2 px-3 py-1.5 rounded-xl bg-inflow text-dark-bg text-xs font-bold shadow-md shadow-inflow/20 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Record First Payment</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] border-t border-dark-border bg-dark-bg/90 backdrop-blur-md flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-dark-surface hover:bg-dark-hover border border-dark-border text-slate-200 hover:text-white text-xs font-bold transition-all shadow-md cursor-pointer active:scale-[0.98]"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
