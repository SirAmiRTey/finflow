import jalaali from 'jalaali-js';
import { toPersianDigits } from './currency';

const TEHRAN_ISO_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tehran',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const PERSIAN_TO_ASCII: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

function toAsciiDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_TO_ASCII[ch] ?? ch);
}

export interface JalaliDateParts {
  year: number;
  month: number;
  day: number;
  formatted: string;
}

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

/**
 * Resolves a Jalali date in Asia/Tehran (+03:30) with an optional day offset
 * (e.g. 0 = Today, -1 = Yesterday), preventing UTC midnight day-shift bugs.
 */
export function getTehranJalaliOffset(offsetDays: number = 0): JalaliDateParts {
  const tehranIso = toAsciiDigits(TEHRAN_ISO_FORMATTER.format(new Date()));
  const match = tehranIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let gy: number;
  let gm: number;
  let gd: number;

  if (match) {
    gy = Number(match[1]);
    gm = Number(match[2]);
    gd = Number(match[3]);
  } else {
    const now = new Date();
    gy = now.getFullYear();
    gm = now.getMonth() + 1;
    gd = now.getDate();
  }

  const shifted = new Date(Date.UTC(gy, gm - 1, gd + offsetDays, 12, 0, 0));
  const j = jalaali.toJalaali(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
  const formatted = `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
  return {
    year: j.jy,
    month: j.jm,
    day: j.jd,
    formatted,
  };
}

export function getCurrentJalali(): JalaliDateParts {
  return getTehranJalaliOffset(0);
}

/**
 * Parses a Jalali string ('1405/09/27', '1405-9-27', or Persian digits)
 * into a Gregorian 'YYYY-MM-DD' string suitable for `<input type="date">`.
 * Returns '' if the input is not a valid Jalali date.
 */
export function jalaliStrToGregorianInput(jalaliStr: string): string {
  const cleaned = toAsciiDigits(jalaliStr).trim();
  const match = cleaned.match(/^(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (!match) return '';

  let jy = Number(match[1]);
  if (jy < 100) jy += 1400;
  const jm = Number(match[2]);
  const gd = Number(match[3]);

  if (!jalaali.isValidJalaaliDate(jy, jm, gd)) return '';
  const g = jalaali.toGregorian(jy, jm, gd);
  return `${String(g.gy).padStart(4, '0')}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
}

/**
 * Converts a Gregorian 'YYYY-MM-DD' `<input type="date">` string
 * into a canonical 'YYYY/MM/DD' Jalali date string.
 */
export function gregorianInputToJalali(isoDate: string): string {
  const cleaned = toAsciiDigits(isoDate).trim();
  const match = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';

  const gy = Number(match[1]);
  const gm = Number(match[2]);
  const gd = Number(match[3]);
  if (gm < 1 || gm > 12 || gd < 1 || gd > 31) return '';

  const probe = new Date(Date.UTC(gy, gm - 1, gd));
  if (
    probe.getUTCFullYear() !== gy ||
    probe.getUTCMonth() + 1 !== gm ||
    probe.getUTCDate() !== gd
  ) {
    return '';
  }

  const j = jalaali.toJalaali(gy, gm, gd);
  return `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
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
