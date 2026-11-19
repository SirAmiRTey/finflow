from typing import Union

PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
ASCII_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def to_persian_digits(value: Union[str, int, float]) -> str:
    return str(value).translate(PERSIAN_DIGITS)


def to_ascii_digits(text: str) -> str:
    if not text:
        return ""
    return str(text).translate(ASCII_DIGITS)


def rials_to_ktoman(rials: int) -> float:
    """1 k-Toman = 1000 Tomans = 10,000 Rials."""
    return round(float(rials) / 10000.0, 4)


def ktoman_to_rials(ktoman: Union[float, int]) -> int:
    """Convert k-Toman to exact integer Iranian Rials."""
    return int(round(float(ktoman) * 10000.0))


def format_ktoman(
    rials: int,
    persian: bool = True,
    show_unit: bool = True,
    precision: int = 1
) -> str:
    """Formats Rials as k-Toman (e.g. '۱۲۵ ک.ت' or '125 k-Toman')."""
    kt = rials_to_ktoman(rials)
    if precision == 0 or kt.is_integer():
        formatted_num = f"{int(kt):,}"
    else:
        formatted_num = f"{kt:,.{precision}f}".rstrip('0').rstrip('.')

    unit = "ک.ت" if persian else "k-Toman"
    if persian:
        formatted_num = to_persian_digits(formatted_num)

    if show_unit:
        return f"{formatted_num} {unit}"
    return formatted_num


def format_rials_full(
    rials: int,
    persian: bool = True
) -> str:
    """Formats full Tomans and Rials breakdown."""
    tomans = rials // 10
    toman_str = f"{tomans:,}"
    rial_str = f"{rials:,}"
    if persian:
        toman_str = to_persian_digits(toman_str)
        rial_str = to_persian_digits(rial_str)
        return f"{toman_str} تومان ({rial_str} ریال)"
    return f"{toman_str} Tomans ({rial_str} IRR)"
