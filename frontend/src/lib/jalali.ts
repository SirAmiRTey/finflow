import jalaali from 'jalaali-js';
import { toPersianDigits } from './currency';

export const JALALI_MONTH_NAMES_FA = [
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

export const JALALI_MONTH_NAMES_EN = [
  'Farvardin',
  'Ordibehesht',
  'Khordad',
  'Tir',
  'Mordad',
  'Shahrivar',
  'Mehr',
  'Aban',
  'Azar',
  'Dey',
  'Bahman',
  'Esfand',
];

export const JALALI_MONTH_NAMES = JALALI_MONTH_NAMES_FA;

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

export function formatJalaliMonthName(year: number, month: number, lang: 'en' | 'fa' = 'en'): string {
  if (lang === 'fa') {
    const monthName = JALALI_MONTH_NAMES_FA[month - 1] || '';
    return `${monthName} ${toPersianDigits(year)}`;
  } else {
    const monthName = JALALI_MONTH_NAMES_EN[month - 1] || '';
    return `${monthName} ${year}`;
  }
}
