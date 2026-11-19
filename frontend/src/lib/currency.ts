// Currency utilities for Iranian Rial and k-Toman (کیلوتومان)

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ASCII_TO_PERSIAN = (str: string) =>
  str.replace(/[0-9]/g, (w) => PERSIAN_DIGITS[+w]);

export function toPersianDigits(value: string | number): string {
  return ASCII_TO_PERSIAN(String(value));
}

export function rialsToKToman(rials: number): number {
  return Math.round((rials / 10000) * 100) / 100;
}

export function kTomanToRials(ktoman: number): number {
  return Math.round(ktoman * 10000);
}

export function formatKToman(
  rialsOrKToman: number,
  isRials: boolean = false,
  showUnit: boolean = true
): string {
  const ktomanVal = isRials ? rialsToKToman(rialsOrKToman) : rialsOrKToman;
  const isNeg = ktomanVal < 0;
  const absVal = Math.abs(ktomanVal);

  const formattedNum = absVal.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });

  const persianFormatted = toPersianDigits(formattedNum);
  const sign = isNeg ? '− ' : '';
  const unit = showUnit ? ' ک.ت' : '';

  return `${sign}${persianFormatted}${unit}`;
}

export function formatRials(rials: number): string {
  const tomans = Math.floor(rials / 10);
  const persianTomans = toPersianDigits(tomans.toLocaleString('en-US'));
  const persianRials = toPersianDigits(rials.toLocaleString('en-US'));
  return `${persianTomans} تومان (${persianRials} ریال)`;
}
