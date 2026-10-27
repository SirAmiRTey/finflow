import React, { useState } from "react";
import {
  Scale,
  Plus,
  Search,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  CheckCircle2,
  Phone,
  Calendar,
  History,
  MoreVertical,
  Edit3,
  Trash2,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { Debt, DebtSummary } from "@/types";
import { formatKToman, formatJalaliRelativeDue } from "@/utils/jalali";
import { CreateDebtModal } from "@/components/debts/CreateDebtModal";
import { RecordPaymentModal } from "@/components/debts/RecordPaymentModal";
import { DebtHistoryDrawer } from "@/components/debts/DebtHistoryDrawer";

interface DebtsViewProps {
  onOpenCreateModal?: () => void;
}

type FilterType = "all" | "lent" | "borrowed" | "overdue" | "settled";

export const DebtsView: React.FC<DebtsViewProps> = () => {
  const queryClient = useQueryClient();

  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<string>("due_date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Modal & Drawer states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [debtToEdit, setDebtToEdit] = useState<Debt | null>(null);
  const [debtToDelete, setDebtToDelete] = useState<Debt | null>(null);
  const [selectedDebtForPayment, setSelectedDebtForPayment] = useState<Debt | null>(null);
  const [paymentModalMode, setPaymentModalMode] = useState<"repayment" | "loan_increase">("repayment");
  const [selectedDebtForHistory, setSelectedDebtForHistory] = useState<Debt | null>(null);
  const [openMenuDebtId, setOpenMenuDebtId] = useState<string | null>(null);

  // Fetch summary KPIs
  const { data: summary } = useQuery<DebtSummary>({
    queryKey: ["debts", "summary"],
    queryFn: async () => {
      const res = await apiClient.get<DebtSummary>("/debts/summary");
      return res.data;
    },
  });

  // Fetch debt list based on filter
  const { data: debts, isLoading } = useQuery<Debt[]>({
    queryKey: ["debts", "list", activeFilter, searchQuery, sortBy, sortOrder],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeFilter === "lent") params.set("type", "lent");
      if (activeFilter === "borrowed") params.set("type", "borrowed");
      if (activeFilter === "overdue") params.set("status", "overdue");
      if (activeFilter === "settled") params.set("status", "settled");

      if (searchQuery.trim()) params.set("search", searchQuery.trim());
      params.set("sort_by", sortBy);
      params.set("order", sortOrder);

      const res = await apiClient.get<Debt[]>(`/debts?${params.toString()}`);
      return res.data;
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`/debts/${id}`);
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
      setOpenMenuDebtId(null);
    },
  });

  const handleDeleteDebt = (debt: Debt) => {
    setDebtToDelete(debt);
    setOpenMenuDebtId(null);
  };

  const handleOpenEdit = (debt: Debt) => {
    setDebtToEdit(debt);
    setIsCreateModalOpen(true);
    setOpenMenuDebtId(null);
  };

  return (
    <div className="space-y-6 animate-fade-in" onClick={() => setOpenMenuDebtId(null)}>
      {/* Executive Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand">
              <Scale className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white tracking-tight">
                Debts & Receivables Ledger
              </h2>
              <p className="text-xs text-slate-400">
                Track counterparties, maturities, promissory notes & installment settlements
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setDebtToEdit(null);
            setIsCreateModalOpen(true);
          }}
          className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold shadow-lg shadow-brand/30 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Debt / Loan</span>
        </button>
      </div>

      {/* KPI 4-Card Grid */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Receivables */}
          <div className="p-4 rounded-2xl bg-dark-surface border border-dark-border relative overflow-hidden group hover:border-inflow/40 transition-all">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-medium">Receivables (Lent)</span>
              <div className="p-1.5 rounded-lg bg-inflow/10 text-inflow">
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-mono font-bold text-inflow tracking-tight tabular-nums flex items-baseline gap-1">
              <span>+{formatKToman(summary.remaining_lent)}</span>
              <span className="text-xs font-sans font-normal text-slate-400">k-Toman</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5 pt-1.5 border-t border-dark-border/60">
              <span>Active Borrowers:</span>
              <span className="font-mono text-slate-300 font-semibold">{summary.active_lent_count} records</span>
            </div>
          </div>

          {/* Payables */}
          <div className="p-4 rounded-2xl bg-dark-surface border border-dark-border relative overflow-hidden group hover:border-outflow/40 transition-all">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-medium">Payables (Borrowed)</span>
              <div className="p-1.5 rounded-lg bg-outflow/10 text-outflow">
                <ArrowDownRight className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-mono font-bold text-outflow tracking-tight tabular-nums flex items-baseline gap-1">
              <span>-{formatKToman(summary.remaining_borrowed)}</span>
              <span className="text-xs font-sans font-normal text-slate-400">k-Toman</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5 pt-1.5 border-t border-dark-border/60">
              <span>Active Lenders:</span>
              <span className="font-mono text-slate-300 font-semibold">{summary.active_borrowed_count} records</span>
            </div>
          </div>

          {/* Net Position */}
          <div className="p-4 rounded-2xl bg-dark-surface border border-dark-border relative overflow-hidden group hover:border-brand/40 transition-all">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-medium">Net Position</span>
              <div className="p-1.5 rounded-lg bg-brand/10 text-brand">
                <Scale className="w-4 h-4" />
              </div>
            </div>
            <div
              className={`text-xl sm:text-2xl font-mono font-bold tracking-tight tabular-nums flex items-baseline gap-1 ${
                parseFloat(summary.net_balance) >= 0 ? "text-inflow" : "text-outflow"
              }`}
            >
              <span>{parseFloat(summary.net_balance) > 0 ? "+" : ""}{formatKToman(summary.net_balance)}</span>
              <span className="text-xs font-sans font-normal text-slate-400">k-Toman</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5 pt-1.5 border-t border-dark-border/60">
              <span>Status:</span>
              <span className={`font-semibold ${parseFloat(summary.net_balance) >= 0 ? "text-inflow" : "text-outflow"}`}>
                {parseFloat(summary.net_balance) >= 0 ? "Net Creditor" : "Net Debtor"}
              </span>
            </div>
          </div>

          {/* Overdue & Urgent */}
          <div className="p-4 rounded-2xl bg-dark-surface border border-dark-border relative overflow-hidden group hover:border-amber-400/40 transition-all">
            <div className="flex items-center justify-between text-slate-400 mb-2">
              <span className="text-xs font-medium">Overdue & Maturities</span>
              <div
                className={`p-1.5 rounded-lg ${
                  summary.overdue_count > 0 ? "bg-outflow/15 text-outflow" : "bg-amber-400/10 text-amber-400"
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-mono font-bold text-white tracking-tight tabular-nums">
              {summary.overdue_count > 0 ? (
                <span className="text-outflow">{summary.overdue_count} Overdue</span>
              ) : (
                <span className="text-inflow">0 Overdue</span>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5 pt-1.5 border-t border-dark-border/60">
              <span>Due in 7 days:</span>
              <span className="font-mono text-amber-400 font-semibold">{summary.due_soon_count} pending</span>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="p-4 rounded-2xl bg-dark-surface border border-dark-border space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Segmented Filter Pills (Horizontal swipeable on mobile) */}
          <div className="flex items-center gap-1.5 p-1 bg-dark-bg/80 rounded-xl border border-dark-border/80 overflow-x-auto no-scrollbar scroll-smooth touch-pan-x w-full md:w-auto">
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                activeFilter === "all"
                  ? "bg-brand text-white shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              All ({summary ? summary.active_lent_count + summary.active_borrowed_count + summary.settled_count : 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("lent")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
                activeFilter === "lent"
                  ? "bg-inflow text-dark-bg font-bold shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Receivables ({summary?.active_lent_count || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("borrowed")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
                activeFilter === "borrowed"
                  ? "bg-outflow text-white font-bold shadow-sm"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>Payables ({summary?.active_borrowed_count || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("overdue")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
                activeFilter === "overdue"
                  ? "bg-outflow/20 text-outflow border border-outflow/40 font-bold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Overdue ({summary?.overdue_count || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("settled")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap ${
                activeFilter === "settled"
                  ? "bg-emerald-500/20 text-inflow border border-inflow/30 font-bold"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Settled ({summary?.settled_count || 0})</span>
            </button>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 md:w-64">
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-500">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                placeholder="Search counterparty or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pr-9 pl-3 py-1.5 rounded-xl bg-dark-bg border border-dark-border text-white text-xs focus:outline-none focus:border-brand placeholder:text-slate-500"
              />
            </div>

            {/* Sort Select */}
            <select
              value={`${sortBy}-${sortOrder}`}
              onChange={(e) => {
                const [by, ord] = e.target.value.split("-") as [string, "asc" | "desc"];
                setSortBy(by);
                setSortOrder(ord);
              }}
              className="px-3 py-1.5 rounded-xl bg-dark-bg border border-dark-border text-slate-300 text-xs focus:outline-none focus:border-brand cursor-pointer"
            >
              <option value="due_date-asc">Maturity (Earliest)</option>
              <option value="due_date-desc">Maturity (Latest)</option>
              <option value="remaining_amount-desc">Balance (Highest)</option>
              <option value="remaining_amount-asc">Balance (Lowest)</option>
              <option value="created_at-desc">Newest Added</option>
              <option value="person_name-asc">Name (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main List / Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-56 rounded-2xl bg-dark-surface/60 border border-dark-border animate-pulse" />
          ))}
        </div>
      ) : debts && debts.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {debts.map((debt) => {
            const isLent = debt.type === "lent";
            const total = parseFloat(debt.amount);
            const remaining = parseFloat(debt.remaining_amount);
            const totalPaid = Math.max(0, total - remaining);
            const paidPct = total > 0 ? Math.min(100, Math.round((totalPaid / total) * 100)) : 0;
            const isSettled = debt.status === "settled" || remaining <= 0;
            const dueInfo = formatJalaliRelativeDue(debt.days_until_due, isSettled);

            return (
              <div
                key={debt.id}
                className="p-5 rounded-2xl bg-dark-surface border border-dark-border hover:border-slate-700/80 transition-all flex flex-col justify-between relative group shadow-md shadow-black/20"
              >
                {/* Card Top: Person & Badges & Menu */}
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      {/* Avatar Circle */}
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shadow-inner ${
                          isLent
                            ? "bg-inflow/15 text-inflow border border-inflow/30"
                            : "bg-outflow/15 text-outflow border border-outflow/30"
                        }`}
                      >
                        {debt.person_name.slice(0, 1)}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white tracking-tight">
                            {debt.person_name}
                          </h4>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                              isLent
                                ? "bg-inflow/10 text-inflow border-inflow/30"
                                : "bg-outflow/10 text-outflow border-outflow/30"
                            }`}
                          >
                            {isLent ? (
                              <>
                                <ArrowUpRight className="w-3 h-3" />
                                <span>They owe you (Receivable)</span>
                              </>
                            ) : (
                              <>
                                <ArrowDownRight className="w-3 h-3" />
                                <span>You owe them (Payable)</span>
                              </>
                            )}
                          </span>
                        </div>

                        {debt.contact_info && (
                          <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-500" />
                            <span>{debt.contact_info}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Context Action Menu */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuDebtId(openMenuDebtId === debt.id ? null : debt.id);
                        }}
                        className="w-7 h-7 rounded-lg bg-dark-bg/60 hover:bg-dark-hover border border-dark-border/80 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {openMenuDebtId === debt.id && (
                        <div
                          className="absolute left-0 mt-1 w-44 bg-dark-bg border border-dark-border rounded-xl shadow-2xl p-1 z-20 space-y-0.5 animate-fade-in"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalMode("loan_increase");
                              setSelectedDebtForPayment(debt);
                              setOpenMenuDebtId(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-brand hover:bg-brand/10 flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-brand" />
                            <span>{isLent ? "Lend More" : "Borrow More"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalMode("repayment");
                              setSelectedDebtForPayment(debt);
                              setOpenMenuDebtId(null);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-inflow hover:bg-inflow/10 flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isLent ? "Receive Payment" : "Make Payment"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(debt)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-dark-hover hover:text-white flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                            <span>Edit Terms</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDebt(debt)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-outflow hover:bg-outflow/10 flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Record</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Financial Figures */}
                  <div className="p-3 rounded-xl bg-dark-bg/60 border border-dark-border/80 mb-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-400">Remaining Balance:</span>
                      <div className="font-mono text-base font-bold text-white tabular-nums">
                        {formatKToman(debt.remaining_amount)}{" "}
                        <span className="text-[11px] font-sans text-slate-400">k-Toman</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1.5 border-t border-dark-border/50">
                      <span>Total Principal:</span>
                      <span className="font-mono text-slate-300 font-semibold">
                        {formatKToman(debt.amount)} k-T
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="pt-1">
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                        <span>Settled: {paidPct}%</span>
                        <span className="font-mono text-inflow">
                          {formatKToman(totalPaid)} k-T paid
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-inflow transition-all duration-500"
                          style={{ width: `${paidPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Due Date & Description */}
                  <div className="space-y-1.5 mb-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>Maturity:</span>
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${dueInfo.badgeClass}`}>
                        {debt.j_due_date ? `${debt.j_due_date} (${dueInfo.label})` : dueInfo.label}
                      </span>
                    </div>

                    {debt.description && (
                      <p className="text-xs text-slate-300 bg-dark-bg/40 p-2 rounded-lg border border-dark-border/40 line-clamp-2">
                        {debt.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="flex items-center gap-1.5 pt-3 border-t border-dark-border/60">
                  {/* Lend / Borrow More Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentModalMode("loan_increase");
                      setSelectedDebtForPayment(debt);
                    }}
                    className="py-2 px-2.5 rounded-xl bg-brand/15 hover:bg-brand/25 border border-brand/30 text-brand text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 active:scale-95"
                    title={isLent ? "Lend additional funds to this person" : "Borrow additional funds from this person"}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isLent ? "Lend More" : "Borrow More"}</span>
                  </button>

                  {/* Record Payment Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentModalMode("repayment");
                      setSelectedDebtForPayment(debt);
                    }}
                    className="flex-1 py-2 px-2.5 rounded-xl bg-inflow/15 hover:bg-inflow/25 border border-inflow/30 text-inflow hover:text-white text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 active:scale-95"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSettled ? "Pay / Receive" : isLent ? "Receive" : "Repay"}</span>
                  </button>

                  {/* History Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedDebtForHistory(debt)}
                    className="py-2 px-2.5 rounded-xl bg-dark-hover hover:bg-dark-border text-slate-300 hover:text-white text-xs font-medium transition-all cursor-pointer flex items-center gap-1"
                    title="View account statement & ledger"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>({debt.payments_count || 0})</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="p-12 text-center rounded-2xl bg-dark-surface border border-dark-border space-y-3">
          <Scale className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-base font-bold text-white">No debt or loan records found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Keep your financial counterparties organized. Track receivables and promissory notes with installment settlements.
          </p>
          <button
            type="button"
            onClick={() => {
              setDebtToEdit(null);
              setIsCreateModalOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Create First Record</span>
          </button>
        </div>
      )}

      {/* Modals & Drawers */}
      <CreateDebtModal
        isOpen={isCreateModalOpen}
        debtToEdit={debtToEdit}
        onClose={() => {
          setIsCreateModalOpen(false);
          setDebtToEdit(null);
        }}
      />

      <RecordPaymentModal
        isOpen={Boolean(selectedDebtForPayment)}
        debt={selectedDebtForPayment}
        defaultMode={paymentModalMode}
        onClose={() => setSelectedDebtForPayment(null)}
      />

      <DebtHistoryDrawer
        isOpen={Boolean(selectedDebtForHistory)}
        debt={selectedDebtForHistory}
        onClose={() => setSelectedDebtForHistory(null)}
        onOpenRecordPayment={(d, mode) => {
          setPaymentModalMode(mode || "repayment");
          setSelectedDebtForPayment(d);
        }}
      />

      {/* Custom Glassmorphic Confirmation Modal */}
      {debtToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          onClick={() => setDebtToDelete(null)}
        >
          <div
            className="w-full max-w-md bg-dark-surface border border-dark-border rounded-2xl p-6 shadow-2xl space-y-4 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-outflow/15 text-outflow border border-outflow/30 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">Delete Counterparty Record</h4>
                <p className="text-xs text-slate-400">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 bg-dark-bg p-3.5 rounded-xl border border-dark-border leading-relaxed">
              Are you sure you want to delete the debt/loan record for{" "}
              <strong className="text-white">"{debtToDelete.person_name}"</strong>? All payment history
              and linked transactions will also be safely removed.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDebtToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-dark-hover transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  deleteMutation.mutate(debtToDelete.id);
                  setDebtToDelete(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-outflow hover:bg-red-600 transition-colors shadow-lg shadow-outflow/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
