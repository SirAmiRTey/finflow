from datetime import date, datetime
from typing import Tuple
from zoneinfo import ZoneInfo
import jdatetime
from backend.app.services.currency import to_ascii_digits

TEHRAN_TZ = ZoneInfo("Asia/Tehran")

JALALI_MONTH_NAMES = [
    "فروردین",
    "اردیبهشت",
    "خرداد",
    "تیر",
    "مرداد",
    "شهریور",
    "مهر",
    "آبان",
    "آذر",
    "دی",
    "بهمن",
    "اسفند"
]


def is_jalali_leap(year: int) -> bool:
    """Returns True if the Solar Hijri year is a leap year (366 days)."""
    return jdatetime.date(year, 1, 1).isleap()


def days_in_jalali_month(year: int, month: int) -> int:
    """
    Returns exact number of days in Jalali month:
    - Months 1-6 (Farvardin - Shahrivar): 31 days
    - Months 7-11 (Mehr - Bahman): 30 days
    - Month 12 (Esfand): 30 days (leap year) or 29 days (standard year)
    """
    if month < 1 or month > 12:
        raise ValueError(f"Invalid Jalali month: {month}. Must be between 1 and 12.")

    if 1 <= month <= 6:
        return 31
    elif 7 <= month <= 11:
        return 30
    else:  # month == 12
        return 30 if is_jalali_leap(year) else 29


def gregorian_to_jalali(d: date) -> Tuple[int, int, int, str]:
    """Converts Gregorian date to (year, month, day, 'YYYY/MM/DD')."""
    j_date = jdatetime.date.fromgregorian(date=d)
    formatted = f"{j_date.year:04d}/{j_date.month:02d}/{j_date.day:02d}"
    return j_date.year, j_date.month, j_date.day, formatted


def jalali_to_gregorian(year: int, month: int, day: int) -> date:
    """Converts Jalali (year, month, day) to Gregorian date."""
    max_days = days_in_jalali_month(year, month)
    if day < 1 or day > max_days:
        raise ValueError(f"Invalid day {day} for Jalali {year}/{month:02d}. Month has {max_days} days.")
    j_date = jdatetime.date(year, month, day)
    return j_date.togregorian()


import re


def parse_jalali_date(jalali_str: str) -> Tuple[int, int, int, date]:
    """
    Parses a Jalali date string e.g. '1403/08/25', '1403-08-25', '1403/08/25 14:32', '03/08/25'
    Returns (year, month, day, gregorian_date).
    """
    clean_str = to_ascii_digits(jalali_str).strip()
    m = re.search(r"(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})", clean_str)
    if not m:
        raise ValueError(f"Invalid Jalali date format: {jalali_str}")

    year = int(m.group(1))
    # Handle two-digit year (e.g. 03 -> 1403)
    if year < 100:
        year += 1400

    month = int(m.group(2))
    day = int(m.group(3))

    g_date = jalali_to_gregorian(year, month, day)
    return year, month, day, g_date


def get_jalali_month_range(year: int, month: int) -> Tuple[date, date]:
    """
    Returns (start_gregorian_date, end_gregorian_date) inclusive
    for filtering database queries over an entire Jalali month.
    """
    num_days = days_in_jalali_month(year, month)
    start_date = jalali_to_gregorian(year, month, 1)
    end_date = jalali_to_gregorian(year, month, num_days)
    return start_date, end_date


def tehran_today() -> date:
    """Returns today's Gregorian date in Asia/Tehran (+03:30)."""
    return datetime.now(TEHRAN_TZ).date()


def current_jalali() -> Tuple[int, int, int, str]:
    """Returns today's Jalali (year, month, day, 'YYYY/MM/DD') in Asia/Tehran."""
    return gregorian_to_jalali(tehran_today())
