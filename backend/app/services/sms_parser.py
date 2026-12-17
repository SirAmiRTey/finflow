import re
from typing import Optional, Dict, Any, List
from datetime import time, date
from pydantic import BaseModel
from backend.app.services.currency import to_ascii_digits, rials_to_ktoman
from backend.app.services.jalali import parse_jalali_date, current_jalali, tehran_today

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
    fee_irr: Optional[int] = None
    fee_ktoman: Optional[float] = None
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
    reference_number: Optional[str] = None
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
    # Check specific merchant / transaction categories first
    specific_cats = ["groceries", "dining", "transport", "bills", "health", "shopping", "salary"]
    for cat in specific_cats:
        for kw in CATEGORY_KEYWORDS.get(cat, []):
            if kw in text:
                return cat
    # Check bank fee fallback
    for kw in CATEGORY_KEYWORDS.get("bank_fee", []):
        if kw in text:
            return "bank_fee"
    return "other"


def parse_bank_sms(raw_text: str) -> Optional[ParsedSMSResult]:
    if not raw_text or len(raw_text.strip()) < 10:
        return None

    normalized = normalize_sms_text(raw_text)

    # 0. Check for non-transactional / OTP / Verification SMS
    otp_keywords = [
        "کد ورود", "رمز پویا", "رمز یکبار مصرف", "کد تایید", "کد فعالسازی",
        "کد اعتبار سنجی", "کد اعتبارسنجی", "کد ثبت نام", "کد انتقال"
    ]
    if any(otp_kw in normalized for otp_kw in otp_keywords):
        return None

    # 1. Detect Bank
    bank = detect_bank(normalized)

    # 2. Extract Reference / Tracking Number
    ref_match = re.search(
        r"(?:پیگیری|کد\s*پیگیری|شماره\s*پیگیری|کد\s*رهگیری|شماره\s*ارجاع|مرجع|رهگیری)[\s:]*([0-9]{4,20})",
        normalized
    )
    ref_code = ref_match.group(1).strip() if ref_match else None

    # 3. Extract Fee first (to isolate it from transaction amount and category)
    fee_irr: Optional[int] = None
    fee_match = re.search(
        r"(?:کارمزد|هزینه\s*کارمزد|کارمزد\s*انتقال|هزینه\s*پیامک)[\s:]*([0-9,]+)\s*(ریال|تومان)?",
        normalized
    )
    if fee_match:
        f_str = fee_match.group(1).replace(",", "")
        f_unit = fee_match.group(2)
        try:
            f_val = int(f_str)
            if f_unit == "تومان":
                f_val *= 10
            fee_irr = f_val
        except ValueError:
            pass

    # 4. Extract Balance (to isolate it from transaction amount)
    balance_irr: Optional[int] = None
    balance_match = re.search(
        r"(?:مانده|موجودی|مانده\s*حساب|مانده\s*قابل\s*برداشت|مانده\s*کل|موجودی\s*حساب)[\s:]*([0-9,]+)\s*(ریال|تومان)?",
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

    # 5. Extract Card Number & Card Last 4
    card_number: Optional[str] = None
    card_last_4: Optional[str] = None

    # Check for masked card (contains asterisks or separators)
    m_card = re.search(
        r"([0-9]{4,6}[-* ]*\*{2,8}[-* ]*[0-9]{4}|\*{4,8}[0-9]{4}|[0-9]{4}[- ][0-9]{4}[- ][0-9]{4}[- ][0-9]{4})",
        normalized
    )
    if m_card:
        raw_card = m_card.group(1).replace("-", "").replace(" ", "")
        digits = re.sub(r"\D", "", raw_card)
        if len(digits) >= 4:
            card_last_4 = digits[-4:]
            card_number = raw_card
    else:
        # Check explicit card keyword (e.g. کارت: 1234, از کارت 1234)
        c_kw = re.search(r"(?:کارت|از\s*کارت|به\s*کارت)[\s:]*([0-9*]{4,19})", normalized)
        if c_kw:
            raw_c = c_kw.group(1).strip()
            digits = re.sub(r"\D", "", raw_c)
            if len(digits) >= 4:
                card_last_4 = digits[-4:]
                if len(digits) == 16 or "*" in raw_c:
                    card_number = raw_c

    # 6. Extract Account Number
    acc_match = re.search(
        r"(?:حساب|سپرده|شماره\s*حساب|از\s*حساب|به\s*حساب|از\s*سپرده|به\s*سپرده)[\s:]*([0-9.-]{6,26})",
        normalized
    )
    account_number = acc_match.group(1).strip() if acc_match else None

    # Clean/sanitize candidate text for amount extraction:
    # Exclude fee, balance, account number, card number, and phone numbers to avoid pattern collision
    clean_for_amt = normalized
    if fee_match:
        clean_for_amt = clean_for_amt.replace(fee_match.group(0), " ")
    if balance_match:
        clean_for_amt = clean_for_amt.replace(balance_match.group(0), " ")
    if acc_match:
        clean_for_amt = clean_for_amt.replace(acc_match.group(0), " ")
    if account_number:
        clean_for_amt = clean_for_amt.replace(account_number, " ")
    if m_card:
        clean_for_amt = clean_for_amt.replace(m_card.group(0), " ")
    elif c_kw:
        clean_for_amt = clean_for_amt.replace(c_kw.group(0), " ")
    # Clean phone numbers (e.g. +98912..., 0912..., +9821..., 021...)
    clean_for_amt = re.sub(r"(?:\+98|0)9\d{9}\b", " ", clean_for_amt)
    clean_for_amt = re.sub(r"(?:\+98|0)\d{9,10}\b", " ", clean_for_amt)

    # 7. Extract Transaction Amount & Type
    amount_irr: Optional[int] = None
    tx_type: Optional[str] = None

    # 7a. Priority 1: Keyword-based amount extraction
    amt_match = re.search(
        r"(?:مبلغ|برداشت|واریز|خرید|کسر|انتقال)(?:\s*(?:مبلغ|وجه))?[\s:]*([+-]?)[ \t]*([0-9,]+)[ \t]*([+-]?)\s*(ریال|تومان)?",
        clean_for_amt
    )
    if amt_match:
        leading_sign = amt_match.group(1)
        amt_str = amt_match.group(2).replace(",", "")
        trailing_sign = amt_match.group(3)
        unit = amt_match.group(4)
        sign = leading_sign or trailing_sign
        try:
            val = int(amt_str)
            if unit == "تومان" or (not unit and bank == "SAMAN" and "بلو" in normalized):
                val *= 10
            if val > 0 and val != balance_irr and val != fee_irr:
                amount_irr = val
                if sign == "+":
                    tx_type = "CREDIT"
                elif sign == "-":
                    tx_type = "DEBIT"
        except ValueError:
            pass

    # 7b. Priority 2: Signed amount notation with boundary constraints on sanitized candidate text
    if not amount_irr:
        signed_m = re.search(
            r"(?<![\w.-])([+-])[ \t]*([0-9,]{3,})[ \t]*(ریال|تومان)?(?![.-]\d)|(?<![\w.-])([0-9,]{3,})[ \t]*([+-])[ \t]*(ریال|تومان)?(?![.-]\d)",
            clean_for_amt
        )
        if signed_m:
            if signed_m.group(1):
                sign = signed_m.group(1)
                num_str = signed_m.group(2)
                unit = signed_m.group(3)
            else:
                num_str = signed_m.group(4)
                sign = signed_m.group(5)
                unit = signed_m.group(6)
            try:
                s_val = int(num_str.replace(",", ""))
                if (
                    s_val > 0
                    and s_val != balance_irr
                    and s_val != fee_irr
                    and str(s_val) != ref_code
                    and str(s_val) != account_number
                ):
                    if unit == "تومان" or (not unit and bank == "SAMAN" and "بلو" in normalized):
                        s_val *= 10
                    amount_irr = s_val
                    tx_type = "CREDIT" if sign == "+" else "DEBIT"
            except ValueError:
                pass

    # 7c. Priority 3: Fallback for amount if targeted regex failed
    if not amount_irr:
        candidates = re.findall(r"(?<![\w.-])([0-9,]{4,})(?![.-]\d)", clean_for_amt)
        for cand in candidates:
            c_val = int(cand.replace(",", ""))
            # Exclude balance, fee, reference code, account number, Jalali years (1400-1415)
            if (
                c_val > 0
                and c_val != balance_irr
                and c_val != fee_irr
                and str(c_val) != ref_code
                and str(c_val) not in (account_number or "")
                and not (1400 <= c_val <= 1415)
            ):
                amount_irr = c_val
                break

    if not amount_irr or amount_irr <= 0:
        return None

    # 7d. Resolve Transaction Type if not determined by signed notation
    if not tx_type:
        credit_matches = re.findall(r"(?:واریز|انتقال\s*به|افزایش|سود\s*سپرده|دریافت)", normalized)
        debit_matches = re.findall(r"(?:برداشت|خرید|کسر|انتقال\s*از|پرداخت\s*قبض|کارمزد)", normalized)

        if credit_matches and not debit_matches:
            tx_type = "CREDIT"
        elif credit_matches and debit_matches:
            pos_credit = normalized.find(credit_matches[0])
            pos_debit = normalized.find(debit_matches[0])
            tx_type = "CREDIT" if pos_credit < pos_debit else "DEBIT"
        else:
            tx_type = "DEBIT"

    # 8. Extract Jalali Date & Time
    date_match = re.search(r"(\d{2,4})[/\-.](\d{1,2})[/\-.](\d{1,2})", normalized)
    if date_match:
        try:
            y, m, d, g_date = parse_jalali_date(date_match.group(0))
            j_date_str = f"{y:04d}/{m:02d}/{d:02d}"
        except Exception:
            y, m, d, j_date_str = current_jalali()
            g_date = tehran_today()
    else:
        y, m, d, j_date_str = current_jalali()
        g_date = tehran_today()

    time_match = re.search(r"(\d{1,2}):(\d{2})(?::(\d{2}))?", normalized)
    tx_time_str = None
    if time_match:
        hh = int(time_match.group(1))
        mm = int(time_match.group(2))
        ss = int(time_match.group(3)) if time_match.group(3) else 0
        tx_time_str = f"{hh:02d}:{mm:02d}:{ss:02d}"

    # 9. Category Detection
    category_slug = detect_category(normalized)

    # 10. Description summary
    desc_label = "برداشت" if tx_type == "DEBIT" else "واریز"
    bank_label = bank if bank != "UNKNOWN" else "بانک"
    description = f"{desc_label} {bank_label}"

    return ParsedSMSResult(
        bank=bank,
        transaction_type=tx_type,
        amount_irr=amount_irr,
        amount_ktoman=rials_to_ktoman(amount_irr),
        fee_irr=fee_irr,
        fee_ktoman=rials_to_ktoman(fee_irr) if fee_irr else None,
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
        reference_number=ref_code,
        detected_category_slug=category_slug,
        description=description,
        confidence=0.95 if bank != "UNKNOWN" and amount_irr else 0.75,
        is_valid=True
    )
