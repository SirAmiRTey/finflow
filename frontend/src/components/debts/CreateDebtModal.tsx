import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Scale,
  Calendar,
  User,
  Phone,
  FileText,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Check,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { Account, CreateDebtPayload, Debt, UpdateDebtPayload } from "@/types";
import { formatKToman, toJalali, getJalaliMonthName } from "@/utils/jalali";

interface CreateDebtModalProps {
  isOpen: boolean;
  onClose: () => void;
  debtToEdit?: Debt | null;
}

const AMOUNT_PRESETS = [500, 1000, 2000, 5000, 10000, 20000];

export const CreateDebtModal: React.FC<CreateDebtModalProps> = ({
  isOpen,
  onClose,
  debtToEdit,
}) => {
  const queryClient = useQueryClient();

  const [personName, setPersonName] = useState("");
  const [debtType, setDebtType] = useState<"lent" | "borrowed">("lent");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [accountId, setAccountId] = useState<string>("");
  const [updateAccountBalance, setUpdateAccountBalance] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  // Fetch accounts for optional linkage
  const { data: accounts } = useQuery<Account[]>({
    queryKey: ["accounts"],
    queryFn: async () => {
      const res = await apiClient.get<Account[]>("/accounts");
      return res.data;
    },
    enabled: isOpen,
  });

  // Prepopulate form when editing
  useEffect(() => {
    if (debtToEdit) {
      setPersonName(debtToEdit.person_name);
      setDebtType(debtToEdit.type);
      setAmount(debtToEdit.amount);
      setDescription(debtToEdit.description || "");
      setContactInfo(debtToEdit.contact_info || "");
      setAccountId(debtToEdit.account_id || "");
      setUpdateAccountBalance(false);
      if (debtToEdit.due_date) {
        setDueDate(new Date(debtToEdit.due_date).toISOString().split("T")[0]);
      } else {
        setDueDate("");
      }
    } else {
      setPersonName("");
      setDebtType("lent");
      setAmount("");
      setDueDate("");
      setDescription("");
      setContactInfo("");
      setAccountId("");
      setUpdateAccountBalance(true);
      setNaturePreset("loan");
    }
    setErrorMessage(null);
  }, [debtToEdit, isOpen]);

  const [naturePreset, setNaturePreset] = useState<"loan" | "shared_expense" | "service">("loan");

  // Invalidate all related financial queries and trigger immediate refetch
  const invalidateAllFinance = async () => {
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
  };

  // Mutations
  const createMutation = useMutation({
    mutationFn: async (payload: CreateDebtPayload) => {
      const res = await apiClient.post<Debt>("/debts", payload);
      return res.data;
    },
    onSuccess: async () => {
      await invalidateAllFinance();
      onClose();
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ")
          : "Failed to save debt record. Please verify inputs.";
      setErrorMessage(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: UpdateDebtPayload }) => {
      const res = await apiClient.put<Debt>(`/debts/${id}`, payload);
      return res.data;
    },
    onSuccess: async () => {
      await invalidateAllFinance();
      onClose();
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ")
          : "Failed to update debt record. Please verify inputs.";
      setErrorMessage(msg);
    },
  });

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!personName.trim()) {
      setErrorMessage("Counterparty name (person or organization) is required.");
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("Amount must be a positive number.");
      return;
    }

    const payload: CreateDebtPayload = {
      person_name: personName.trim(),
      type: debtType,
      amount: parsedAmount,
      description: description.trim() || null,
      contact_info: contactInfo.trim() || null,
      account_id: accountId || null,
      update_account_balance: updateAccountBalance,
      due_date: dueDate ? new Date(dueDate).toISOString() : null,
    };

    if (debtToEdit) {
      updateMutation.mutate({ id: debtToEdit.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  // Quick Due Date Helpers
  const setQuickDueDate = (days: number | null) => {
    if (days === null) {
      setDueDate("");
      return;
    }
    const d = new Date();
    d.setDate(d.getDate() + days);
    setDueDate(d.toISOString().split("T")[0]);
  };

  const getJalaliDueDatePreview = () => {
    if (!dueDate) return "No due date";
    try {
      const { jy, jm, jd } = toJalali(new Date(dueDate));
      return `${jd} ${getJalaliMonthName(jm)} ${jy} (${jy}/${String(jm).padStart(2, "0")}/${String(jd).padStart(2, "0")})`;
    } catch {
      return dueDate;
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-dark-surface border border-dark-border rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Pull Handle Indicator */}
        <div className="w-12 h-1.5 bg-slate-700/60 rounded-full mx-auto mt-2.5 mb-1 sm:hidden shrink-0" />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dark-border/80 bg-dark-bg/40">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold ${
                debtType === "lent"
                  ? "bg-inflow/15 text-inflow border border-inflow/30"
                  : "bg-outflow/15 text-outflow border border-outflow/30"
              }`}
            >
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                {debtToEdit ? "Edit Debt / Credit" : "New Debt or Credit"}
              </h3>
              <p className="text-[11px] text-slate-400">
                {debtType === "lent"
                  ? "Record money you lent (receivable - they owe you)"
                  : "Record money you borrowed (payable - you owe them)"}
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

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-outflow/10 border border-outflow/30 text-outflow text-xs flex items-center gap-2">
              <span className="font-semibold">{errorMessage}</span>
            </div>
          )}

          {/* Type Switcher Segmented Control */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Transaction Type
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-dark-bg rounded-xl border border-dark-border">
              <button
                type="button"
                onClick={() => setDebtType("lent")}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  debtType === "lent"
                    ? "bg-inflow text-dark-bg shadow-md shadow-inflow/20"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Lent (They Owe Me)</span>
              </button>
              <button
                type="button"
                onClick={() => setDebtType("borrowed")}
                className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  debtType === "borrowed"
                    ? "bg-outflow text-white shadow-md shadow-outflow/20"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <ArrowDownRight className="w-4 h-4" />
                <span>Borrowed (I Owe Them)</span>
              </button>
            </div>

            {/* Nature / Reason Presets (for lent debts) */}
            {debtType === "lent" && !debtToEdit && (
              <div className="mt-2.5 p-2 rounded-xl bg-dark-bg/60 border border-dark-border/60">
                <span className="text-[10px] text-slate-400 font-semibold block mb-1.5">
                  Origin & Accounting Nature:
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNaturePreset("loan");
                      setUpdateAccountBalance(true);
                    }}
                    className={`px-2 py-1.5 rounded-lg text-left text-[10px] font-bold transition-all border cursor-pointer ${
                      naturePreset === "loan"
                        ? "bg-brand/15 text-brand border-brand/40 shadow-sm"
                        : "bg-dark-surface/60 text-slate-400 border-dark-border hover:text-white"
                    }`}
                  >
                    <div>💵 Cash Loan</div>
                    <div className="text-[9px] text-slate-400 font-normal leading-tight mt-0.5">
                      Transfers money out now
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNaturePreset("shared_expense");
                      setUpdateAccountBalance(false);
                      if (!description) setDescription("Shared purchase / paid on behalf");
                    }}
                    className={`px-2 py-1.5 rounded-lg text-left text-[10px] font-bold transition-all border cursor-pointer ${
                      naturePreset === "shared_expense"
                        ? "bg-inflow/15 text-inflow border-inflow/40 shadow-sm"
                        : "bg-dark-surface/60 text-slate-400 border-dark-border hover:text-white"
                    }`}
                  >
                    <div>🛒 Shared Expense</div>
                    <div className="text-[9px] text-slate-400 font-normal leading-tight mt-0.5">
                      Already paid on card
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNaturePreset("service");
                      setUpdateAccountBalance(false);
                      if (!description) setDescription("Service rendered / invoice");
                    }}
                    className={`px-2 py-1.5 rounded-lg text-left text-[10px] font-bold transition-all border cursor-pointer ${
                      naturePreset === "service"
                        ? "bg-cyan-500/15 text-cyan-400 border-cyan-500/40 shadow-sm"
                        : "bg-dark-surface/60 text-slate-400 border-dark-border hover:text-white"
                    }`}
                  >
                    <div>💼 Work / Service</div>
                    <div className="text-[9px] text-slate-400 font-normal leading-tight mt-0.5">
                      Invoice / receivables
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Person Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Counterparty Name <span className="text-brand">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                autoFocus
                placeholder="e.g., Ali Rezaei, Resalat Bank, Tech Corp"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Amount (k-Toman) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Principal Amount (k-Toman) <span className="text-brand">*</span>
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
                inputMode="decimal"
                step="any"
                required
                placeholder="e.g. 5000 (for 5M Toman)"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white font-mono text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500 pr-16"
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-xs text-slate-400 font-mono">
                k-Toman
              </div>
            </div>

            {/* Amount Presets */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[10px] text-slate-400">Presets:</span>
              {AMOUNT_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAmount(String(p))}
                  className="px-2 py-0.5 rounded-md bg-dark-bg hover:bg-dark-border border border-dark-border/80 text-[10px] font-mono text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  {formatKToman(p)}
                </button>
              ))}
            </div>
          </div>

          {/* Due Date & Jalali Conversion */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                Maturity / Due Date
              </label>
              <span className="text-[11px] text-cyan-400 font-medium">
                {getJalaliDueDatePreview()}
              </span>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Calendar className="w-4 h-4" />
              </div>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </div>

            {/* Quick Due Date Presets */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[10px] text-slate-400">Quick due:</span>
              <button
                type="button"
                onClick={() => setQuickDueDate(null)}
                className={`px-2 py-0.5 rounded-md text-[10px] border transition-colors cursor-pointer ${
                  !dueDate
                    ? "bg-brand/20 border-brand/40 text-brand font-semibold"
                    : "bg-dark-bg border-dark-border/80 text-slate-400 hover:text-white"
                }`}
              >
                No Due Date
              </button>
              <button
                type="button"
                onClick={() => setQuickDueDate(7)}
                className="px-2 py-0.5 rounded-md bg-dark-bg hover:bg-dark-border border border-dark-border/80 text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                +1 Week
              </button>
              <button
                type="button"
                onClick={() => setQuickDueDate(30)}
                className="px-2 py-0.5 rounded-md bg-dark-bg hover:bg-dark-border border border-dark-border/80 text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                +1 Month
              </button>
              <button
                type="button"
                onClick={() => setQuickDueDate(90)}
                className="px-2 py-0.5 rounded-md bg-dark-bg hover:bg-dark-border border border-dark-border/80 text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                +3 Months
              </button>
            </div>
          </div>

          {/* Contact Info & Source Account (2 Cols) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Contact Info */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Contact Info (Optional)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                  <Phone className="w-3.5 h-3.5" />
                </div>
                <input
                  type="text"
                  placeholder="Phone, email or handle"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Account Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Linked Account (Optional)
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
          </div>

          {/* Account Balance Synchronization Toggle */}
          {accountId && !debtToEdit && (
            <div className="p-3.5 rounded-xl bg-dark-bg/80 border border-dark-border/80 flex items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    debtType === "lent"
                      ? "bg-outflow/15 text-outflow border border-outflow/20"
                      : "bg-inflow/15 text-inflow border border-inflow/20"
                  }`}
                >
                  {debtType === "lent" ? (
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
                    {debtType === "lent"
                      ? "Deducts from account & logs an expense transaction (you paid money out)."
                      : "Deposits into account & logs an income transaction (you received money)."}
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
          )}

          {/* Description / Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Notes & Description (Optional)
            </label>
            <div className="relative">
              <div className="absolute top-2.5 left-3 pointer-events-none text-slate-500">
                <FileText className="w-4 h-4" />
              </div>
              <textarea
                rows={2}
                placeholder="Reason for debt, check number, agreement terms..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full pl-10 pr-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500 resize-none"
              />
            </div>
          </div>

          {/* Actions Footer */}
          <div className="pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] px-1 flex items-center justify-end gap-2.5 shrink-0 border-t border-dark-border/40 mt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2.5 rounded-xl bg-dark-bg hover:bg-dark-hover border border-dark-border text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold shadow-lg shadow-brand/25 flex items-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              {isPending ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{debtToEdit ? "Save Changes" : "Save Record"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
