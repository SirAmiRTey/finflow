import jalaali from 'jalaali-js';
import { toPersianDigits } from './currency';

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export function getCurrentJalali(): { year: number; month: number; day: number; formatted: string } {
  const now = new Date();
  const j = jalaali.toJalaali(now);
  const formatted = `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
  return {
    year: j.jy,
    month: j.jm,
    day: j.jd,
    formatted,
  };
}

export function getDaysInJalaliMonth(year: number, month: number): number {
  return jalaali.jalaaliMonthLength(year, month);
}

export function formatJalaliMonthName(year: number, month: number): string {
  const monthName = JALALI_MONTH_NAMES[month - 1] || '';
  return `${monthName} ${toPersianDigits(year)}`;
}
