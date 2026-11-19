import re
from typing import Optional, Dict, Any, List
from datetime import time, date
from pydantic import BaseModel
from backend.app.services.currency import to_ascii_digits, rials_to_ktoman
from backend.app.services.jalali import parse_jalali_date, current_jalali

BANK_SIGNATURES: Dict[str, List[str]] = {
    "MELLAT": ["ملت", "بانک ملت", "mellat"],
    "MELLI": ["ملی", "بانک ملی", "بام", "ساپتا", "bmi"],
    "PASARGAD": ["پاسارگاد", "بانک پاسارگاد", "bpi", "ویپاد"],
    "TEJARAT": ["تجارت", "بانک تجارت", "tejarat"],
    "SAMAN": ["سامان", "بانک سامان", "بلوبانک", "بلو", "saman", "blubank"],
    "RESALAT": ["رسالت", "قرض الحسنه رسالت", "resalat"],
    "SEPAH": ["سپه", "بانک سپه", "sepah"],
    "SADERAT": ["صادرات", "بانک صادرات", "saderat"],
    "PARSIAN": ["پارسیان", "بانک پارسیان", "parsian"],
    "KESHAVARZI": ["کشاورزی", "بانک کشاورزی"],
}

BANK_BINS: Dict[str, str] = {
    "610433": "MELLAT",
    "603799": "MELLI",
    "502229": "PASARGAD",
    "639347": "PASARGAD",
    "585983": "TEJARAT",
    "621986": "SAMAN",
    "504172": "RESALAT",
    "589210": "SEPAH",
    "603769": "SADERAT",
    "622106": "PARSIAN",
    "627884": "PARSIAN",
    "603770": "KESHAVARZI",
}

CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "groceries": ["هایپرمارکت", "کوروش", "جانبو", "فروشگاه", "میوه", "نانوایی", "پروتئینی", "گوشت", "لبنیات", "سوپر", "افق"],
    "dining": ["رستوران", "کافه", "فست فود", "پیتزا", "کباب", "اسنپ فود", "ساندویچ", "طباخی", "قهوه", "ابمیوه"],
    "transport": ["اسنپ", "تپسی", "تاکسی", "مترو", "بنزین", "جایگاه سوخت", "پارکینگ", "راه آهن", "بلیط", "هواپیما", "پمپ بنزین"],
    "bills": ["همراه اول", "ایرانسل", "رایتل", "قبض", "آب", "برق", "گاز", "مخابرات", "توانیر", "شاتل", "آسیاتک"],
    "health": ["داروخانه", "درمانگاه", "بیمارستان", "کلینیک", "مطب", "آزمایشگاه", "دندانپزشکی", "دکتر"],
    "shopping": ["دیجی کالا", "پوشاک", "لباس", "کفش", "شاپ", "بوتیک", "آرایشی", "عطر", "خرید اینترنتی"],
    "salary": ["حقوق", "واریز حقوق", "پاداش", "دستمزد", "تسویه حقوق"],
    "bank_fee": ["کارمزد", "هزینه پیامک", "کارمزد انتقال", "ابطال"],
}


class ParsedSMSResult(BaseModel):
    bank: str
    transaction_type: str  # DEBIT or CREDIT
    amount_irr: int
    amount_ktoman: float
    balance_irr: Optional[int] = None
    balance_ktoman: Optional[float] = None
    jalali_date: str
    jalali_year: int
    jalali_month: int
    jalali_day: int
    gregorian_date: date
    transaction_time: Optional[str] = None
    card_number: Optional[str] = None
    card_last_4: Optional[str] = None
    account_number: Optional[str] = None
    detected_category_slug: str = "other"
    description: Optional[str] = None
    confidence: float = 0.9
    is_valid: bool = True


def normalize_sms_text(text: str) -> str:
    if not text:
        return ""
    # Transliterate digits
    normalized = to_ascii_digits(text)
    # Arabic letters normalization
    normalized = normalized.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه")
    # Clean zero-width non-joiners and multiple spaces
    normalized = re.sub(r"[\u200c\u200b]", " ", normalized)
    normalized = re.sub(r"[ \t]+", " ", normalized)
    return normalized.strip()


def detect_bank(text: str) -> str:
    # Check by BIN if card number present
    for bin_code, bank in BANK_BINS.items():
        if bin_code in text:
            return bank

    # Check by keywords
    for bank, signatures in BANK_SIGNATURES.items():
        for sig in signatures:
            if sig in text:
                return bank

    return "UNKNOWN"


def detect_category(text: str) -> str:
    for cat, keywords in CATEGORY_KEYWORDS.items():
        for kw in keywords:
            if kw in text:
                return cat
    return "other"


def parse_bank_sms(raw_text: str) -> Optional[ParsedSMSResult]:
    if not raw_text or len(raw_text.strip()) < 10:
        return None

    normalized = normalize_sms_text(raw_text)

    # 0. Check for non-transactional / OTP / Verification SMS
    otp_keywords = ["کد ورود", "رمز پویا", "رمز یکبار مصرف", "کد تایید", "کد فعالسازی", "کد اعتبار سنجی"]
    if any(otp_kw in normalized for otp_kw in otp_keywords):
        return None

    # 1. Detect Bank
    bank = detect_bank(normalized)

    # 2. Detect Transaction Type
    tx_type = "DEBIT"
    credit_matches = re.findall(r"(?:واریز|انتقال\s*به|افزایش|سود\s*سپرده|دریافت)", normalized)
    debit_matches = re.findall(r"(?:برداشت|خرید|کسر|انتقال\s*از|پرداخت\s*قبض|کارمزد)", normalized)

    if credit_matches and not debit_matches:
        tx_type = "CREDIT"
    elif credit_matches and debit_matches:
        # Check which keyword appears first or is near the amount
        pos_credit = normalized.find(credit_matches[0])
        pos_debit = normalized.find(debit_matches[0])
        tx_type = "CREDIT" if pos_credit < pos_debit else "DEBIT"

    # 3. Extract Balance first (to isolate it from transaction amount)
    balance_irr: Optional[int] = None
    balance_match = re.search(
        r"(?:مانده|موجودی|مانده\s*حساب|مانده\s*قابل\s*برداشت)[\s:]*([0-9,]+)\s*(ریال|تومان)?",
        normalized
    )
    if balance_match:
        bal_str = balance_match.group(1).replace(",", "")
        unit = balance_match.group(2)
        try:
            val = int(bal_str)
            if unit == "تومان":
                val *= 10
            balance_irr = val
        except ValueError:
            pass

    # 4. Extract Transaction Amount
    amount_irr: Optional[int] = None

    # Targeted regex for amount
    amt_match = re.search(
        r"(?:مبلغ|برداشت|واریز|خرید|کسر|انتقال)[\s:]*([0-9,]+)\s*(ریال|تومان)?",
        normalized
    )

    if amt_match:
        amt_str = amt_match.group(1).replace(",", "")
        unit = amt_match.group(2)
        try:
            val = int(amt_str)
            if unit == "تومان":
                val *= 10
            # If the extracted amount equals the balance, ensure we didn't pick up the balance
            if balance_irr and val == balance_irr and balance_match:
                # Look for other numbers
                all_numbers = re.findall(r"([0-9,]{4,})", normalized)
                for num_str in all_numbers:
                    cleaned_num = int(num_str.replace(",", ""))
                    if cleaned_num != balance_irr:
                        val = cleaned_num
                        break
            amount_irr = val
        except ValueError:
            pass

    # Fallback for amount if targeted regex failed
    if not amount_irr:
        candidates = re.findall(r"([0-9,]{4,})", normalized)
        for cand in candidates:
            c_val = int(cand.replace(",", ""))
            if c_val != balance_irr:
                amount_irr = c_val
                break

    if not amount_irr or amount_irr <= 0:
        return None

    # 5. Extract Card or Account Number
    card_number = None
    card_last_4 = None
    account_number = None

    card_match = re.search(r"(?:کارت|از\s*کارت|به\s*کارت|از|به)?[\s:]*([0-9*]{4,6}[-*]*[0-9*]{4,6})", normalized)
    if card_match:
        raw_card = card_match.group(1).replace("-", "").replace(" ", "")
        if len(raw_card) >= 4 and ("*" in raw_card or len(raw_card) == 16):
            card_number = raw_card
            digits_only = re.sub(r"\D", "", raw_card)
            if len(digits_only) >= 4:
                card_last_4 = digits_only[-4:]

    acc_match = re.search(r"(?:حساب|سپرده|از\s*حساب|به\s*سپرده)[\s:]*([0-9.-]{6,26})", normalized)
    if acc_match:
        account_number = acc_match.group(1).strip()

    # 6. Extract Jalali Date & Time
    date_match = re.search(r"(\d{2,4})[/\-](\d{1,2})[/\-](\d{1,2})", normalized)
    if date_match:
        try:
            y, m, d, g_date = parse_jalali_date(date_match.group(0))
            j_date_str = f"{y:04d}/{m:02d}/{d:02d}"
        except Exception:
            y, m, d, j_date_str = current_jalali()
            g_date = date.today()
    else:
        y, m, d, j_date_str = current_jalali()
        g_date = date.today()

    time_match = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", normalized)
    tx_time_str = None
    if time_match:
        hh = int(time_match.group(1))
        mm = int(time_match.group(2))
        ss = int(time_match.group(3)) if time_match.group(3) else 0
        tx_time_str = f"{hh:02d}:{mm:02d}:{ss:02d}"

    # 7. Category Detection
    category_slug = detect_category(normalized)

    # 8. Description summary
    desc_label = "برداشت" if tx_type == "DEBIT" else "واریز"
    bank_label = bank if bank != "UNKNOWN" else "بانک"
    description = f"{desc_label} {bank_label}"

    return ParsedSMSResult(
        bank=bank,
        transaction_type=tx_type,
        amount_irr=amount_irr,
        amount_ktoman=rials_to_ktoman(amount_irr),
        balance_irr=balance_irr,
        balance_ktoman=rials_to_ktoman(balance_irr) if balance_irr else None,
        jalali_date=j_date_str,
        jalali_year=y,
        jalali_month=m,
        jalali_day=d,
        gregorian_date=g_date,
        transaction_time=tx_time_str,
        card_number=card_number,
        card_last_4=card_last_4,
        account_number=account_number,
        detected_category_slug=category_slug,
        description=description,
        confidence=0.95 if bank != "UNKNOWN" and amount_irr else 0.75,
        is_valid=True
    )
