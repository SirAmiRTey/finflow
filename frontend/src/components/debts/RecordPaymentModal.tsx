import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  CheckCircle2,
  Calendar,
  FileText,
  Wallet,
  Sparkles,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { Account, CreateDebtPaymentPayload, Debt } from "@/types";
import { formatKToman, toJalali, getJalaliMonthName } from "@/utils/jalali";

interface RecordPaymentModalProps {
  isOpen: boolean;
  debt: Debt | null;
  onClose: () => void;
  defaultMode?: "repayment" | "loan_increase";
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  isOpen,
  debt,
  onClose,
  defaultMode = "repayment",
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

  const [actionType, setActionType] = useState<"repayment" | "loan_increase">("repayment");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [notes, setNotes] = useState("");
  const [accountId, setAccountId] = useState("");
  const [updateAccountBalance, setUpdateAccountBalance] = useState<boolean>(true);
  const [settlementMode, setSettlementMode] = useState<"reimbursement" | "income" | "balance_only">("reimbursement");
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
      const mode = defaultMode || "repayment";
      setActionType(mode);
      const rem = parseFloat(debt.remaining_amount) || 0;
      if (mode === "repayment") {
        setAmount(rem > 0 ? debt.remaining_amount : "");
      } else {
        setAmount("");
      }
      setPaymentDate(new Date().toISOString().split("T")[0]);
      setNotes("");
      setAccountId(debt.account_id || "");
      setUpdateAccountBalance(true);
      setSettlementMode("reimbursement");
    }
    setErrorMessage(null);
  }, [debt, isOpen, defaultMode]);

  const paymentMutation = useMutation({
    mutationFn: async (payload: CreateDebtPaymentPayload) => {
      if (!debt) throw new Error("No debt selected");
      const res = await apiClient.post<Debt>(`/debts/${debt.id}/payments`, payload);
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
      onClose();
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ")
          : "Failed to record transaction. Please verify inputs.";
      setErrorMessage(msg);
    },
  });

  if (!isOpen || !debt) return null;

  const remaining = parseFloat(debt.remaining_amount) || 0;
  const isLent = debt.type === "lent";
  const isSettled = debt.status === "settled" || remaining === 0;

  const handleFullSettlement = () => {
    setAmount(debt.remaining_amount);
  };

  const handleHalfSettlement = () => {
    const half = (remaining / 2).toFixed(2);
    setAmount(String(parseFloat(half)));
  };

  const handleQuickAdd = (addK: number) => {
    const current = parseFloat(amount) || 0;
    setAmount(String(current + addK));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("Transaction amount must be greater than zero.");
      return;
    }

    paymentMutation.mutate({
      amount: parsedAmount,
      type: actionType,
      payment_date: paymentDate ? new Date(paymentDate).toISOString() : null,
      notes: notes.trim() || null,
      account_id: accountId || null,
      update_account_balance: updateAccountBalance,
      settlement_mode: settlementMode,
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

  const numericAmount = parseFloat(amount) || 0;

  // Calculate projected net position:
  // positive = receivable (counterparty owes user), negative = payable (user owes counterparty)
  const currentNet = isSettled ? 0 : isLent ? remaining : -remaining;
  let projectedNet = currentNet;
  if (actionType === "loan_increase") {
    projectedNet = isLent ? currentNet + numericAmount : currentNet - numericAmount;
  } else {
    // Repayment
    projectedNet = isLent ? currentNet - numericAmount : currentNet + numericAmount;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-dark-surface border border-dark-border rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto mt-2.5 sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-border/80 bg-dark-bg/40">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold border ${
                actionType === "repayment"
                  ? "bg-inflow/15 border-inflow/30 text-inflow"
                  : "bg-brand/15 border-brand/30 text-brand"
              }`}
            >
              {actionType === "repayment" ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                {actionType === "repayment"
                  ? isLent
                    ? "Receive Settlement / Repayment"
                    : "Pay Debt Settlement"
                  : isLent
                  ? "Lend Additional Funds"
                  : "Borrow Additional Funds"}
              </h3>
              <p className="text-[11px] text-slate-400">
                Counterparty: <span className="text-white font-semibold">{debt.person_name}</span>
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

        {/* Action Type Segmented Tabs */}
        <div className="p-4 pb-0">
          <div className="grid grid-cols-2 p-1 bg-dark-bg/90 rounded-xl border border-dark-border/80">
            <button
              type="button"
              onClick={() => {
                setActionType("repayment");
                setAmount(remaining > 0 ? debt.remaining_amount : "");
                setErrorMessage(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                actionType === "repayment"
                  ? "bg-inflow text-dark-bg shadow-md"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isLent ? "Record Repayment" : "Pay Back"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActionType("loan_increase");
                setAmount("");
                setErrorMessage(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                actionType === "loan_increase"
                  ? "bg-brand text-white shadow-md shadow-brand/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isLent ? "Lend More" : "Borrow More"}</span>
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-outflow/10 border border-outflow/30 text-outflow text-xs">
              {errorMessage}
            </div>
          )}

          {/* Current Debt & Projected Snapshot */}
          <div className="p-3.5 rounded-xl bg-dark-bg/80 border border-dark-border/80 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] text-slate-400">Current Balance:</div>
                <div className="font-mono text-base font-bold text-white">
                  {formatKToman(debt.remaining_amount)}{" "}
                  <span className="text-xs font-sans text-slate-400">k-Toman</span>
                </div>
              </div>

              <div className="text-right">
                <div className="text-[10px] text-slate-400">
                  {Math.abs(projectedNet) < 0.001
                    ? "Settlement Status:"
                    : projectedNet > 0
                    ? "Projected (Receivable):"
                    : "Projected (Payable):"}
                </div>
                <div
                  className={`font-mono text-base font-bold ${
                    Math.abs(projectedNet) < 0.001
                      ? "text-inflow"
                      : projectedNet > 0
                      ? "text-inflow"
                      : "text-amber-400"
                  }`}
                >
                  {Math.abs(projectedNet) < 0.001
                    ? "Fully Settled (0)"
                    : `${formatKToman(Math.abs(projectedNet))} k-Toman`}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1.5 border-t border-dark-border/50">
              <span>Original Principal: {formatKToman(debt.amount)} k-T</span>
              <span
                className={`px-1.5 py-0.5 rounded border font-semibold ${
                  isSettled
                    ? "bg-slate-800 text-slate-300 border-slate-700"
                    : isLent
                    ? "bg-inflow/10 text-inflow border-inflow/30"
                    : "bg-outflow/10 text-outflow border-outflow/30"
                }`}
              >
                {isSettled ? "Settled" : isLent ? "Receivable" : "Payable"}
              </span>
            </div>

            {/* Overpayment position flip alert */}
            {actionType === "repayment" && ((isLent && projectedNet < -0.001) || (!isLent && projectedNet > 0.001)) && (
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                <span>
                  Overpayment: This transaction exceeds the balance and flips position to{" "}
                  <strong>
                    {formatKToman(Math.abs(projectedNet))} k-Toman (
                    {projectedNet > 0 ? "Receivable - They will owe you" : "Payable - You will owe them"}
                    )
                  </strong>
                  .
                </span>
              </div>
            )}
          </div>

          {/* Transaction Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {actionType === "loan_increase"
                  ? isLent
                    ? "Additional Loan Amount (k-Toman)"
                    : "Additional Borrowed Amount (k-Toman)"
                  : "Repayment Amount (k-Toman)"}{" "}
                <span className="text-brand">*</span>
              </label>
              {numericAmount > 0 && (
                <span className="text-[11px] font-mono text-brand font-semibold">
                  = {formatKToman(numericAmount * 1000)} Toman
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                required
                autoFocus
                placeholder={
                  actionType === "loan_increase"
                    ? "e.g. 1000 (= 1,000,000 Toman)"
                    : "Enter settlement amount"
                }
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white font-mono text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand pr-16"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-xs text-slate-400 font-mono">
                k-Toman
              </div>
            </div>

            {/* Quick Settle / Quick Add Chips */}
            {actionType === "repayment" ? (
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                {remaining > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={handleFullSettlement}
                      className="px-2.5 py-1 rounded-lg bg-inflow/15 hover:bg-inflow/25 border border-inflow/30 text-[11px] font-bold text-inflow transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Full Settlement ({formatKToman(debt.remaining_amount)})</span>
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
                  </>
                ) : (
                  <>
                    <span className="text-[10px] text-slate-500">Quick amount:</span>
                    {[500, 1000, 2000, 5000].map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setAmount(String(k))}
                        className="px-2 py-0.5 rounded-lg bg-inflow/10 hover:bg-inflow/20 border border-inflow/30 text-[10px] font-mono font-bold text-inflow transition-colors cursor-pointer"
                      >
                        {formatKToman(k)} k-T
                      </button>
                    ))}
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <span className="text-[10px] text-slate-500">Quick add:</span>
                {[500, 1000, 2000, 5000].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleQuickAdd(k)}
                    className="px-2 py-0.5 rounded-lg bg-brand/10 hover:bg-brand/20 border border-brand/30 text-[10px] font-mono font-bold text-brand transition-colors cursor-pointer"
                  >
                    +{formatKToman(k)} k-T
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Transaction Date */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                {actionType === "loan_increase" ? "Disbursement Date" : "Payment Date"}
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
              {actionType === "loan_increase"
                ? isLent
                  ? "Source Account (Paid from)"
                  : "Destination Account (Deposited to)"
                : isLent
                ? "Destination Account (Deposited to)"
                : "Source Account (Paid from)"}{" "}
              <span className="text-slate-500 font-normal">(Optional)</span>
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

          {/* Account Balance Synchronization Toggle */}
          {accountId && (
            <div className="space-y-2.5">
              <div className="p-3.5 rounded-xl bg-dark-bg/80 border border-dark-border/80 flex items-center justify-between gap-3 animate-fade-in">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      (actionType === "loan_increase" ? isLent : !isLent)
                        ? "bg-outflow/15 text-outflow border border-outflow/20"
                        : "bg-inflow/15 text-inflow border border-inflow/20"
                    }`}
                  >
                    {(actionType === "loan_increase" ? isLent : !isLent) ? (
                      <ArrowDownRight className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <span>Sync with Account Balance</span>
                      <span className="text-[10px] text-slate-400 font-normal">
                        ({updateAccountBalance ? "Active" : "Disabled"})
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {actionType === "loan_increase"
                        ? isLent
                          ? `Deducts from account (you lent more to ${debt.person_name}).`
                          : `Deposits to account (borrowed more from ${debt.person_name}).`
                        : isLent
                        ? `Deposits funds to account (${debt.person_name} paid you).`
                        : `Deducts from account (you repaid ${debt.person_name}).`}
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={updateAccountBalance}
                    onChange={(e) => setUpdateAccountBalance(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand"></div>
                </label>
              </div>

              {/* Settlement Accounting Classification (when counterparty repays us) */}
              {actionType === "repayment" && isLent && updateAccountBalance && (
                <div className="p-3 rounded-xl bg-dark-bg/60 border border-dark-border/60 space-y-2 animate-fade-in">
                  <label className="block text-[11px] font-bold text-slate-300">
                    Payment Classification & Nature:
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSettlementMode("reimbursement")}
                      className={`p-2 rounded-lg text-left text-[10px] font-bold transition-all border cursor-pointer ${
                        settlementMode === "reimbursement"
                          ? "bg-inflow/15 text-inflow border-inflow/40 shadow-sm"
                          : "bg-dark-surface/60 text-slate-400 border-dark-border hover:text-white"
                      }`}
                    >
                      <div className="font-semibold text-white">Reimbursement</div>
                      <div className="text-[9px] text-slate-400 font-normal mt-0.5 leading-tight">
                        Shared expense / loan return
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettlementMode("income")}
                      className={`p-2 rounded-lg text-left text-[10px] font-bold transition-all border cursor-pointer ${
                        settlementMode === "income"
                          ? "bg-brand/15 text-brand border-brand/40 shadow-sm"
                          : "bg-dark-surface/60 text-slate-400 border-dark-border hover:text-white"
                      }`}
                    >
                      <div className="font-semibold text-white">Service Revenue</div>
                      <div className="text-[9px] text-slate-400 font-normal mt-0.5 leading-tight">
                        Earned operating income
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSettlementMode("balance_only")}
                      className={`p-2 rounded-lg text-left text-[10px] font-bold transition-all border cursor-pointer ${
                        settlementMode === "balance_only"
                          ? "bg-cyan-500/15 text-cyan-400 border-cyan-500/40 shadow-sm"
                          : "bg-dark-surface/60 text-slate-400 border-dark-border hover:text-white"
                      }`}
                    >
                      <div className="font-semibold text-white">Balance Only</div>
                      <div className="text-[9px] text-slate-400 font-normal mt-0.5 leading-tight">
                        No revenue record logged
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Remarks or Notes (Optional)
            </label>
            <div className="relative">
              <div className="absolute top-2.5 left-3 pointer-events-none text-slate-500">
                <FileText className="w-3.5 h-3.5" />
              </div>
              <input
                type="text"
                placeholder={
                  actionType === "loan_increase"
                    ? "e.g. Loan phase 2, emergency loan, shopping..."
                    : "e.g. Reference number, cash receipt, bank transfer..."
                }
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
              className={`px-5 py-2.5 rounded-xl text-xs font-bold shadow-lg flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
                actionType === "repayment"
                  ? "bg-inflow hover:bg-emerald-500 text-dark-bg shadow-inflow/20"
                  : "bg-brand hover:bg-brand-hover text-white shadow-brand/30"
              }`}
            >
              {paymentMutation.isPending ? (
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : actionType === "repayment" ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {actionType === "repayment"
                  ? "Confirm Payment"
                  : isLent
                  ? "Confirm Additional Loan"
                  : "Confirm Additional Borrowing"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
