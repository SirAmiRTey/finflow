import jalaali from "jalaali-js";

export const JALALI_MONTH_NAMES = [
  "Farvardin", "Ordibehesht", "Khordad",
  "Tir", "Mordad", "Shahrivar",
  "Mehr", "Aban", "Azar",
  "Dey", "Bahman", "Esfand"
];

export interface JalaliComponents {
  jy: number;
  jm: number;
  jd: number;
  period: string; // 'YYYY-MM'
}

/**
 * Converts a Gregorian Date or ISO string into Jalali components.
 */
export function toJalali(dateInput: Date | string = new Date()): JalaliComponents {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const gYear = d.getFullYear();
  const gMonth = d.getMonth() + 1;
  const gDay = d.getDate();

  const { jy, jm, jd } = jalaali.toJalaali(gYear, gMonth, gDay);
  const period = `${jy}-${String(jm).padStart(2, "0")}`;

  return { jy, jm, jd, period };
}

/**
 * Returns the month name for 1-indexed Jalali month.
 */
export function getJalaliMonthName(monthNumber: number): string {
  if (monthNumber < 1 || monthNumber > 12) return "";
  return JALALI_MONTH_NAMES[monthNumber - 1];
}

/**
 * Converts 'YYYY-MM' period string into human label, e.g. '1405-07' -> 'Mehr 1405'.
 * Also handles quick-range keys ('7d', '30d', '1y', 'all').
 */
export function getJalaliPeriodLabel(periodStr: string): string {
  if (!periodStr) return "";
  const lower = periodStr.toLowerCase().trim();
  if (lower === "7d") return "Last 7 Days";
  if (lower === "30d") return "Last 30 Days";
  if (lower === "1y") return "Last 1 Year";
  if (lower === "all") return "All Time";

  if (!periodStr.includes("-")) return periodStr;
  const [yearStr, monthStr] = periodStr.split("-");
  const month = parseInt(monthStr, 10);
  return `${getJalaliMonthName(month)} ${yearStr}`;
}

/**
 * Returns human date string, e.g. "Mehr 10, 1405".
 */
export function formatJalaliDate(dateInput: Date | string): string {
  const { jy, jm, jd } = toJalali(dateInput);
  return `${getJalaliMonthName(jm)} ${jd}, ${jy}`;
}

/**
 * Returns the current active Jalali period 'YYYY-MM'.
 */
export function getCurrentJalaliPeriod(): string {
  const { period } = toJalali(new Date());
  return period;
}

/**
 * Clean Number & Currency Formatter for k-Toman amounts.
 * - If whole integer (or ends in .00), completely omits decimal places:
 *   5000.00 -> "5,000", -6498.00 -> "-6,498", 26437.00 -> "26,437".
 * - If meaningful decimal fractions exist, displays up to 1-2 decimal places without trailing zeros:
 *   44.80 -> "44.8", 12.75 -> "12.75".
 * - Optional includeSuffix parameter defaults to false.
 */
export function formatKToman(amount: number | string, includeSuffix = false): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (isNaN(num) || num === null || num === undefined) {
    return includeSuffix ? "0 k-Toman" : "0";
  }
  if (num === 0) {
    return includeSuffix ? "0 k-Toman" : "0";
  }

  const formatted = num.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  return includeSuffix ? `${formatted} k-Toman` : formatted;
}

/**
 * Returns human-readable relative due status for debts with styling tokens.
 */
export function formatJalaliRelativeDue(daysUntilDue?: number | null, isSettled = false): {
  label: string;
  badgeClass: string;
  isOverdue: boolean;
} {
  if (isSettled) {
    return {
      label: "تسویه شده (Settled)",
      badgeClass: "text-inflow bg-inflow/10 border-inflow/30",
      isOverdue: false,
    };
  }
  if (daysUntilDue === undefined || daysUntilDue === null) {
    return {
      label: "بدون سررسید",
      badgeClass: "text-slate-400 bg-slate-800/40 border-slate-700/40",
      isOverdue: false,
    };
  }
  if (daysUntilDue < 0) {
    const overdueDays = Math.abs(daysUntilDue);
    return {
      label: `${overdueDays} روز معوق (Overdue)`,
      badgeClass: "text-outflow bg-outflow/10 border-outflow/30 font-semibold animate-pulse",
      isOverdue: true,
    };
  }
  if (daysUntilDue === 0) {
    return {
      label: "سررسید امروز (Due Today)",
      badgeClass: "text-amber-400 bg-amber-400/10 border-amber-400/30 font-semibold",
      isOverdue: false,
    };
  }
  if (daysUntilDue <= 3) {
    return {
      label: `${daysUntilDue} روز مانده`,
      badgeClass: "text-amber-400 bg-amber-400/10 border-amber-400/30",
      isOverdue: false,
    };
  }
  return {
    label: `${daysUntilDue} روز مانده`,
    badgeClass: "text-cyan-400 bg-cyan-400/10 border-cyan-400/20",
    isOverdue: false,
  };
}
