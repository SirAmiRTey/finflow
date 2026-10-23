import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  CheckCircle2,
  Calendar,
  FileText,
  Wallet,
  Sparkles,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { Account, CreateDebtPaymentPayload, Debt } from "@/types";
import { formatKToman, toJalali, getJalaliMonthName } from "@/utils/jalali";

interface RecordPaymentModalProps {
  isOpen: boolean;
  debt: Debt | null;
  onClose: () => void;
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  isOpen,
  debt,
  onClose,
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

  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [notes, setNotes] = useState("");
  const [accountId, setAccountId] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch accounts
  const { data: accounts } = useQuery<Account[]>({
    queryKey: ["accounts"],
    queryFn: async () => {
      const res = await apiClient.get<Account[]>("/accounts");
      return res.data;
    },
    enabled: isOpen,
  });

  useEffect(() => {
    if (debt) {
      setAmount(debt.remaining_amount); // Default to full remaining balance
      setPaymentDate(new Date().toISOString().split("T")[0]);
      setNotes("");
      setAccountId(debt.account_id || "");
    }
    setErrorMessage(null);
  }, [debt, isOpen]);

  const paymentMutation = useMutation({
    mutationFn: async (payload: CreateDebtPaymentPayload) => {
      if (!debt) throw new Error("No debt selected");
      const res = await apiClient.post<Debt>(`/debts/${debt.id}/payments`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMessage(
        err.response?.data?.detail || "Failed to record payment. Please verify inputs."
      );
    },
  });

  if (!isOpen || !debt) return null;

  const remaining = parseFloat(debt.remaining_amount);
  const isLent = debt.type === "lent";

  const handleFullSettlement = () => {
    setAmount(debt.remaining_amount);
  };

  const handleHalfSettlement = () => {
    const half = (remaining / 2).toFixed(2);
    setAmount(String(parseFloat(half)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("Payment amount must be greater than zero.");
      return;
    }

    if (parsedAmount > remaining) {
      setErrorMessage(
        `Payment amount (${formatKToman(parsedAmount)} k-Toman) cannot exceed remaining balance (${formatKToman(remaining)} k-Toman).`
      );
      return;
    }

    paymentMutation.mutate({
      amount: parsedAmount,
      payment_date: paymentDate ? new Date(paymentDate).toISOString() : null,
      notes: notes.trim() || null,
      account_id: accountId || null,
    });
  };

  const getJalaliDatePreview = () => {
    if (!paymentDate) return "";
    try {
      const { jy, jm, jd } = toJalali(new Date(paymentDate));
      return `${jd} ${getJalaliMonthName(jm)} ${jy}`;
    } catch {
      return paymentDate;
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-dark-surface border border-dark-border rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto mt-2.5 sm:hidden" />
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-border/80 bg-dark-bg/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-inflow/15 border border-inflow/30 text-inflow flex items-center justify-center font-bold">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                Record Settlement & Payment
              </h3>
              <p className="text-[11px] text-slate-400">
                {isLent
                  ? `Receipt of funds from: ${debt.person_name}`
                  : `Disbursement of payment to: ${debt.person_name}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-dark-surface hover:bg-dark-hover border border-dark-border flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-outflow/10 border border-outflow/30 text-outflow text-xs">
              {errorMessage}
            </div>
          )}

          {/* Current Debt Snapshot */}
          <div className="p-3.5 rounded-xl bg-dark-bg/80 border border-dark-border/80 flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-400">Remaining Balance Due:</div>
              <div className="font-mono text-lg font-bold text-white">
                {formatKToman(debt.remaining_amount)} <span className="text-xs font-sans text-slate-400">k-Toman</span>
              </div>
            </div>
            <div className="text-right">
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${
                  isLent
                    ? "bg-inflow/10 text-inflow border-inflow/30"
                    : "bg-outflow/10 text-outflow border-outflow/30"
                }`}
              >
                {isLent ? "Receivable" : "Payable"}
              </span>
              <div className="text-[10px] text-slate-500 mt-1">
                of Total: {formatKToman(debt.amount)} k-T
              </div>
            </div>
          </div>

          {/* Payment Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Payment Amount (k-Toman) <span className="text-brand">*</span>
              </label>
              {amount && !isNaN(parseFloat(amount)) && (
                <span className="text-[11px] font-mono text-brand font-semibold">
                  = {formatKToman(parseFloat(amount) * 1000)} Toman
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type="number"
                step="any"
                required
                autoFocus
                placeholder="Enter amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white font-mono text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand pr-16"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-xs text-slate-400 font-mono">
                k-Toman
              </div>
            </div>

            {/* Quick Settle Chips */}
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={handleFullSettlement}
                className="px-2.5 py-1 rounded-lg bg-inflow/15 hover:bg-inflow/25 border border-inflow/30 text-[11px] font-bold text-inflow transition-colors cursor-pointer flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" />
                <span>Full Settlement 100% ({formatKToman(debt.remaining_amount)})</span>
              </button>
              {remaining > 1 && (
                <button
                  type="button"
                  onClick={handleHalfSettlement}
                  className="px-2.5 py-1 rounded-lg bg-dark-bg hover:bg-dark-border border border-dark-border text-[11px] text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  50% Balance
                </button>
              )}
            </div>
          </div>

          {/* Payment Date */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Payment Date
              </label>
              <span className="text-[11px] text-cyan-400 font-medium">
                {getJalaliDatePreview()}
              </span>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Calendar className="w-4 h-4" />
              </div>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full pl-10 pr-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </div>
          </div>

          {/* Account Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Funding Account / Wallet (Optional)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Wallet className="w-3.5 h-3.5" />
              </div>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
              >
                <option value="">No linked account</option>
                {accounts?.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatKToman(acc.current_balance)} k-T)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Notes or Transaction Ref (Optional)
            </label>
            <div className="relative">
              <div className="absolute top-2.5 left-3 pointer-events-none text-slate-500">
                <FileText className="w-3.5 h-3.5" />
              </div>
              <input
                type="text"
                placeholder="e.g. Reference number, cash receipt, bank transfer ID..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={paymentMutation.isPending}
              className="px-4 py-2.5 rounded-xl bg-dark-bg hover:bg-dark-hover border border-dark-border text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={paymentMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-inflow hover:bg-emerald-500 text-dark-bg text-xs font-bold shadow-lg shadow-inflow/20 flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              {paymentMutation.isPending ? (
                <div className="w-4 h-4 border-2 border-dark-bg/30 border-t-dark-bg rounded-full animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>Confirm Payment</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
