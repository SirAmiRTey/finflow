import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Check, Calendar, ArrowDownRight, ArrowUpRight, Wallet, AlertCircle } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { CategoryIcon } from "@/components/common/CategoryIcon";
import { useAuthStore } from "@/store/useAuthStore";
import { formatKToman, toJalali, getJalaliMonthName } from "@/utils/jalali";
import { Account, Category, Transaction, UpdateTransactionPayload } from "@/types";

interface EditTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: Transaction | null;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  isOpen,
  onClose,
  transaction,
}) => {
  const queryClient = useQueryClient();
  const { accounts } = useAuthStore();

  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState<string>("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [txDate, setTxDate] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch categories
  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories"],
    queryFn: async () => {
      const res = await apiClient.get<Category[]>("/categories");
      return res.data;
    },
    enabled: isOpen,
  });

  const filteredCategories = categories.filter((c) => c.type === type);

  // Populate form with existing transaction data
  useEffect(() => {
    if (transaction && isOpen) {
      setType(transaction.type);
      setAmount(transaction.amount);
      setSelectedCategoryId(transaction.category_id);
      setSelectedAccountId(transaction.account_id);
      setDescription(transaction.description || "");
      if (transaction.transaction_date) {
        setTxDate(new Date(transaction.transaction_date).toISOString().split("T")[0]);
      } else {
        setTxDate(new Date().toISOString().split("T")[0]);
      }
      setErrorMsg(null);
    }
  }, [transaction, isOpen]);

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

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!transaction) throw new Error("No transaction selected");
      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        throw new Error("Please enter a valid amount greater than 0.");
      }
      if (!selectedCategoryId) {
        throw new Error("Please select a category.");
      }
      if (!selectedAccountId) {
        throw new Error("Please select an account.");
      }

      const payload: UpdateTransactionPayload = {
        type,
        amount: parsedAmount,
        category_id: selectedCategoryId,
        account_id: selectedAccountId,
        description: description.trim() || undefined,
        transaction_date: txDate ? new Date(txDate).toISOString() : undefined,
      };

      const res = await apiClient.patch(`/transactions/${transaction.id}`, payload);
      return res.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
        queryClient.invalidateQueries({ queryKey: ["accounts"] }),
      ]);
      await useAuthStore.getState().fetchProfile();
      onClose();
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail;
      setErrorMsg(typeof detail === "string" ? detail : err.message || "Failed to update transaction.");
    },
  });

  if (!isOpen || !transaction) return null;

  const numericAmount = parseFloat(amount) || 0;

  const getJalaliDateLabel = () => {
    if (!txDate) return "";
    try {
      const { jy, jm, jd } = toJalali(new Date(txDate));
      return `${jd} ${getJalaliMonthName(jm)} ${jy}`;
    } catch {
      return txDate;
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
        className="relative w-full max-w-lg bg-dark-surface border border-dark-border rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Pull Handle Indicator */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto -mt-2 mb-3 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-dark-border/60">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-xl ${type === "expense" ? "bg-outflow/10 text-outflow" : "bg-inflow/10 text-inflow"}`}>
              {type === "expense" ? <ArrowDownRight className="w-5 h-5" /> : <ArrowUpRight className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-lg font-bold text-white tracking-tight">Edit Transaction</h3>
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-brand" />
                <span>{getJalaliDateLabel()}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit modal"
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-dark-hover transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3 rounded-xl bg-outflow-dim border border-outflow/30 text-outflow text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setErrorMsg(null);
            updateMutation.mutate();
          }}
          className="mt-4 space-y-4"
        >
          {/* Segmented Type Control */}
          <div className="grid grid-cols-2 p-1 bg-dark-bg rounded-xl border border-dark-border">
            <button
              type="button"
              onClick={() => setType("expense")}
              className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                type === "expense"
                  ? "bg-outflow text-white shadow-lg shadow-outflow/25"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ArrowDownRight className="w-4 h-4" />
              <span>Expense (Outflow)</span>
            </button>
            <button
              type="button"
              onClick={() => setType("income")}
              className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                type === "income"
                  ? "bg-inflow text-white shadow-lg shadow-inflow/25"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>Income (Inflow)</span>
            </button>
          </div>

          {/* Amount Input with Live Converter Tag */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">Amount (in k-Toman)</label>
              {numericAmount > 0 && (
                <span className="text-[11px] font-mono font-bold text-brand bg-brand/10 border border-brand/20 px-2 py-0.5 rounded-md">
                  = {(numericAmount * 1000).toLocaleString()} Tomans
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-dark-bg border border-dark-border rounded-xl px-4 py-2.5 text-xl font-mono font-bold text-white placeholder-slate-600 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand pr-20"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400 bg-dark-surface px-2 py-1 rounded-md border border-dark-border">
                k-Toman
              </span>
            </div>
          </div>

          {/* Date Picker */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-300">Transaction Date</label>
              <span className="text-[11px] text-cyan-400 font-medium">{getJalaliDateLabel()}</span>
            </div>
            <div className="relative">
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="w-full bg-dark-bg border border-dark-border rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Category Selector Grid */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">Category</label>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-44 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => {
                const isSelected = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isSelected
                        ? "bg-brand/15 border-brand text-white shadow-md shadow-brand/15 scale-[1.02]"
                        : "bg-dark-bg/80 border-dark-border text-slate-400 hover:text-slate-200 hover:bg-dark-hover"
                    }`}
                  >
                    <div
                      className="p-1 rounded-lg"
                      style={{
                        backgroundColor: `${cat.color_hex}20`,
                        color: cat.color_hex,
                      }}
                    >
                      <CategoryIcon name={cat.icon} className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] font-medium truncate w-full text-center leading-tight">
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account Selector & Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Wallet / Account</label>
              <div className="relative">
                <Wallet className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="w-full bg-dark-bg border border-dark-border rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-brand cursor-pointer appearance-none"
                >
                  {accounts.map((acc: Account) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatKToman(acc.current_balance)} k-T)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Note</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What was this for?"
                className="w-full bg-dark-bg border border-dark-border rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl bg-dark-hover hover:bg-slate-700/60 border border-dark-border text-slate-300 text-xs font-semibold transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="flex-1 py-3 px-4 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold shadow-lg shadow-brand/30 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-98 disabled:opacity-50"
            >
              {updateMutation.isPending ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
