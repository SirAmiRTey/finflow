import pytest
from datetime import date
from backend.app.services.jalali import (
    days_in_jalali_month,
    is_jalali_leap,
    gregorian_to_jalali,
    jalali_to_gregorian,
    parse_jalali_date,
    get_jalali_month_range
)


def test_jalali_month_lengths():
    """First 6 months are 31 days, next 5 are 30 days."""
    for m in range(1, 7):
        assert days_in_jalali_month(1403, m) == 31
    for m in range(7, 12):
        assert days_in_jalali_month(1403, m) == 30


def test_jalali_leap_year_astronomical_truth():
    """
    Solar Hijri 1403 is officially an astronomical leap year (Esfand has 30 days).
    1404 is a standard non-leap year (Esfand has 29 days).
    """
    assert is_jalali_leap(1403) is True
    assert days_in_jalali_month(1403, 12) == 30

    assert is_jalali_leap(1404) is False
    assert days_in_jalali_month(1404, 12) == 29


def test_conversions_roundtrip():
    """Verifies bidirectional conversion between Gregorian and Jalali."""
    # Nowrouz 1403 = 2024-03-20
    g_nowrouz = date(2024, 3, 20)
    y, m, d, j_str = gregorian_to_jalali(g_nowrouz)
    assert (y, m, d) == (1403, 1, 1)
    assert j_str == "1403/01/01"

    g_back = jalali_to_gregorian(1403, 1, 1)
    assert g_back == g_nowrouz

    # Last day of Esfand 1403 (leap) = 2025-03-20
    g_esfand_last = jalali_to_gregorian(1403, 12, 30)
    assert g_esfand_last == date(2025, 3, 20)


def test_parse_jalali_date_formats():
    y, m, d, g_d = parse_jalali_date("1403/08/25")
    assert (y, m, d) == (1403, 8, 25)

    y2, m2, d2, _ = parse_jalali_date("1403-08-25")
    assert (y2, m2, d2) == (1403, 8, 25)

    # Two-digit year prefix
    y3, m3, d3, _ = parse_jalali_date("03/08/25")
    assert (y3, m3, d3) == (1403, 8, 25)

    # Date with trailing time and hyphen time
    y4, m4, d4, _ = parse_jalali_date("1403/08/25 14:32")
    assert (y4, m4, d4) == (1403, 8, 25)

    y5, m5, d5, _ = parse_jalali_date("1403/08/25-14:32")
    assert (y5, m5, d5) == (1403, 8, 25)


def test_jalali_month_range_boundaries():
    start, end = get_jalali_month_range(1403, 1)
    assert start == date(2024, 3, 20)
    assert end == date(2024, 4, 19)
    # Month 1 has 31 days
    assert (end - start).days + 1 == 31


def test_invalid_jalali_inputs():
    with pytest.raises(ValueError):
        days_in_jalali_month(1403, 13)

    with pytest.raises(ValueError):
        jalali_to_gregorian(1403, 1, 32)
