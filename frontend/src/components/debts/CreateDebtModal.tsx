import React, { useState, useEffect } from "react";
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
    }
    setErrorMessage(null);
  }, [debtToEdit, isOpen]);

  // Mutations
  const createMutation = useMutation({
    mutationFn: async (payload: CreateDebtPayload) => {
      const res = await apiClient.post<Debt>("/debts", payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMessage(
        err.response?.data?.detail || "خطا در ثبت اطلاعات بدهی/طلب. لطفاً ورودی‌ها را بررسی کنید."
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: UpdateDebtPayload }) => {
      const res = await apiClient.put<Debt>(`/debts/${id}`, payload);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMessage(
        err.response?.data?.detail || "خطا در بروزرسانی اطلاعات. لطفاً ورودی‌ها را بررسی کنید."
      );
    },
  });

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!personName.trim()) {
      setErrorMessage("نام طرف حساب (شخص یا شرکت) الزامی است.");
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("مبلغ باید عددی بزرگتر از صفر باشد.");
      return;
    }

    const payload: CreateDebtPayload = {
      person_name: personName.trim(),
      type: debtType,
      amount: parsedAmount,
      description: description.trim() || null,
      contact_info: contactInfo.trim() || null,
      account_id: accountId || null,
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
    if (!dueDate) return "بدون تاریخ سررسید";
    try {
      const { jy, jm, jd } = toJalali(new Date(dueDate));
      return `${jd} ${getJalaliMonthName(jm)} ${jy} (${jy}/${String(jm).padStart(2, "0")}/${String(jd).padStart(2, "0")})`;
    } catch {
      return dueDate;
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-dark-surface border border-dark-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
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
                {debtToEdit ? "ویرایش بدهی / طلب" : "ثبت بدهی یا طلب جدید"}
              </h3>
              <p className="text-[11px] text-slate-400">
                {debtType === "lent"
                  ? "ثبت پولی که به شخصی قرض داده‌اید (طلبکار هستید)"
                  : "ثبت پولی که از شخصی قرض گرفته‌اید (بدهکار هستید)"}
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
              نوع تراکنش مالی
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
                <span>طلبکارم (بهم بدهکاره)</span>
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
                <span>بدهکارم (بهش بدهکارم)</span>
              </button>
            </div>
          </div>

          {/* Person Name */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              نام طرف حساب (شخص / شرکت / بانک) <span className="text-brand">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-500">
                <User className="w-4 h-4" />
              </div>
              <input
                type="text"
                required
                autoFocus
                placeholder="مثلاً: علی رضایی، بانک رسالت، صندوق وام"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Amount (k-Toman) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-300">
                مبلغ اصلی (k-Toman) <span className="text-brand">*</span>
              </label>
              {amount && !isNaN(parseFloat(amount)) && (
                <span className="text-[11px] font-mono text-brand font-semibold">
                  = {formatKToman(parseFloat(amount) * 1000)} تومان
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type="number"
                step="any"
                required
                placeholder="مثلاً 5000 (برای ۵ میلیون تومان)"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white font-mono text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500"
              />
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-xs text-slate-400 font-mono">
                k-Toman
              </div>
            </div>

            {/* Amount Presets */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[10px] text-slate-400">پیش‌فرض:</span>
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
                موعد بازپرداخت (سررسید)
              </label>
              <span className="text-[11px] text-cyan-400 font-medium">
                {getJalaliDueDatePreview()}
              </span>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-500">
                <Calendar className="w-4 h-4" />
              </div>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full pr-10 pl-3 py-2.5 rounded-xl bg-dark-bg border border-dark-border text-white text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
              />
            </div>

            {/* Quick Due Date Presets */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[10px] text-slate-400">سررسید سریع:</span>
              <button
                type="button"
                onClick={() => setQuickDueDate(null)}
                className={`px-2 py-0.5 rounded-md text-[10px] border transition-colors cursor-pointer ${
                  !dueDate
                    ? "bg-brand/20 border-brand/40 text-brand font-semibold"
                    : "bg-dark-bg border-dark-border/80 text-slate-400 hover:text-white"
                }`}
              >
                بدون سررسید
              </button>
              <button
                type="button"
                onClick={() => setQuickDueDate(7)}
                className="px-2 py-0.5 rounded-md bg-dark-bg hover:bg-dark-border border border-dark-border/80 text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                +۱ هفته
              </button>
              <button
                type="button"
                onClick={() => setQuickDueDate(30)}
                className="px-2 py-0.5 rounded-md bg-dark-bg hover:bg-dark-border border border-dark-border/80 text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                +۱ ماه
              </button>
              <button
                type="button"
                onClick={() => setQuickDueDate(90)}
                className="px-2 py-0.5 rounded-md bg-dark-bg hover:bg-dark-border border border-dark-border/80 text-[10px] text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                +۳ ماه
              </button>
            </div>
          </div>

          {/* Contact Info & Source Account (2 Cols) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Contact Info */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                اطلاعات تماس (اختیاری)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-500">
                  <Phone className="w-3.5 h-3.5" />
                </div>
                <input
                  type="text"
                  placeholder="0912... یا آیدی"
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Account Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                حساب مرتبط (اختیاری)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-500">
                  <Wallet className="w-3.5 h-3.5" />
                </div>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                >
                  <option value="">بدون انتساب به حساب</option>
                  {accounts?.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatKToman(acc.current_balance)} k-T)
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Description / Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              توضیحات و بابت (اختیاری)
            </label>
            <div className="relative">
              <div className="absolute top-2.5 right-3 pointer-events-none text-slate-500">
                <FileText className="w-4 h-4" />
              </div>
              <textarea
                rows={2}
                placeholder="دلیل بدهی، شماره چک، توافق بازپرداخت یا هر نکته مهم..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full pr-10 pl-3 py-2 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand placeholder:text-slate-500 resize-none"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2.5 rounded-xl bg-dark-bg hover:bg-dark-hover border border-dark-border text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              انصراف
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
              <span>{debtToEdit ? "ذخیره تغییرات" : "ثبت در سامانه"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
