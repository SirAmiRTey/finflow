import pytest
from backend.app.services.sms_parser import parse_bank_sms, normalize_sms_text, detect_bank, detect_category


def test_sms_normalization():
    raw = "بانک ملت\nبرداشت: ۱,۲۵۰,۰۰۰ ريال\nاز كارت: ۶۱۰۴۳۳******۱۲۳۴"
    norm = normalize_sms_text(raw)
    assert "1,250,000" in norm
    assert "610433******1234" in norm
    assert "کارت" in norm  # Arabic kaf converted to Persian kaf


def test_mellat_sms_parsing():
    sms = """بانک ملت
برداشت: ۱,۲۵۰,۰۰۰ ریال
از: ۶۱۰۴۳۳******۱۲۳۴
مانده: ۴۵,۲۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۵-۱۴:۳۲"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.bank == "MELLAT"
    assert res.transaction_type == "DEBIT"
    assert res.amount_irr == 1_250_000
    assert res.amount_ktoman == 125.0
    assert res.balance_irr == 45_200_000
    assert res.card_last_4 == "1234"
    assert res.jalali_date == "1403/08/25"
    assert res.transaction_time == "14:32:00"


def test_pasargad_sms_parsing():
    sms = """بانک پاسارگاد
برداشت مبلغ: ۳,۰۰۰,۰۰۰ ریال
از سپرده: ۱-۱۲۳۴۵۶۷-۸۵۰-۱۲۳
موجودی: ۲۱,۴۵۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۵ ۱۱:۲۰
فروشگاه هایپرمارکت کوروش"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.bank == "PASARGAD"
    assert res.transaction_type == "DEBIT"
    assert res.amount_irr == 3_000_000
    assert res.amount_ktoman == 300.0
    assert res.balance_irr == 21_450_000
    assert res.detected_category_slug == "groceries"


def test_melli_sms_parsing():
    sms = """بانک ملی ایران
واریز: ۱۵,۰۰۰,۰۰۰ ریال
به: ۶۰۳۷۹۹******۹۸۷۶
مانده: ۱۲۰,۰۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۴ ۱۸:۴۵
واریز حقوق"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.bank == "MELLI"
    assert res.transaction_type == "CREDIT"
    assert res.amount_irr == 15_000_000
    assert res.amount_ktoman == 1500.0
    assert res.card_last_4 == "9876"
    assert res.detected_category_slug == "salary"


def test_saman_blubank_sms_parsing():
    sms = """بلوبانک
برداشت: ۵۰,۰۰۰ تومان
از کارت: ۶۲۱۹۸۶******۵۶۷۸
مانده: ۱,۲۰۰,۰۰۰ تومان
اسنپ فود"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.bank == "SAMAN"
    assert res.transaction_type == "DEBIT"
    # 50,000 Tomans = 500,000 IRR = 50 k-Toman
    assert res.amount_irr == 500_000
    assert res.amount_ktoman == 50.0
    assert res.card_last_4 == "5678"
    assert res.detected_category_slug == "dining"


def test_tejarat_sms_parsing():
    sms = """بانک تجارت
برداشت: ۷۵۰,۰۰۰ ریال
از کارت: ۵۸۵۹۸۳******۴۳۲۱
مانده: ۸,۵۰۰,۰۰۰ ریال
جایگاه سوخت بنزین
۱۴۰۳/۰۸/۲۰ ۰۸:۱۰"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.bank == "TEJARAT"
    assert res.transaction_type == "DEBIT"
    assert res.amount_irr == 750_000
    assert res.card_last_4 == "4321"
    assert res.detected_category_slug == "transport"


def test_resalat_sms_parsing():
    sms = """قرض الحسنه رسالت
واریز مبلغ: ۱۰,۰۰۰,۰۰۰ ریال
به حساب: ۱۰.۱۲۳۴۵۶.۱
موجودی: ۱۵,۴۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۵ ۰۹:۱۵"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.bank == "RESALAT"
    assert res.transaction_type == "CREDIT"
    assert res.amount_irr == 10_000_000
    assert res.amount_ktoman == 1000.0
    assert res.balance_irr == 15_400_000


def test_invalid_sms_returns_none():
    assert parse_bank_sms("") is None
    assert parse_bank_sms("سلام چطوری؟") is None
    assert parse_bank_sms("کد ورود شما ۱۲۳۴۵ است.") is None


def test_sms_with_tracking_code_before_card():
    """Verifies that an 8-digit tracking code does not clobber masked card extraction."""
    sms = """بانک ملت
کد پیگیری: 12345678
برداشت: ۵۰,۰۰۰ ریال
کارت: ۶۱۰۴۳۳******۱۲۳۴
موجودی: ۲,۰۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۰"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.amount_irr == 50_000
    assert res.card_last_4 == "1234"
    assert res.card_number == "610433******1234"
    assert res.reference_number == "12345678"


def test_sms_with_4digit_card_format():
    """Verifies Iranian bank SMS format with just 4-digit card reference (e.g. از کارت ۱۲۳۴)."""
    sms = """بانک پاسارگاد
برداشت از کارت ۱۲۳۴
مبلغ: ۵۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۰ ۱۲:۳۰
مانده: ۱,۰۰۰,۰۰۰ ریال"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.amount_irr == 50_000
    assert res.card_last_4 == "1234"
    assert res.balance_irr == 1_000_000


def test_sms_with_fee_before_amount():
    """Verifies that fee before transfer does not get picked up as the transaction amount."""
    sms = """بانک سامان
کارمزد انتقال: ۱,۲۰۰ ریال
انتقال: ۱,۰۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۰"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.amount_irr == 1_000_000
    assert res.fee_irr == 1_200
    assert res.fee_ktoman == 0.12


def test_sms_with_signed_amount():
    """Verifies signed amounts (+500,000 or -2,500,000) and ensures account number is not picked as amount."""
    sms_credit = """بانک ملی
حساب ۱۲۳۴۵۶۷۸
+۵۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۰ ۱۱:۲۰
مانده: ۵,۰۰۰,۰۰۰ ریال"""
    res_c = parse_bank_sms(sms_credit)
    assert res_c is not None
    assert res_c.amount_irr == 500_000
    assert res_c.transaction_type == "CREDIT"
    assert res_c.account_number == "12345678"

    sms_debit = """بانک ملی ایران
انتقال از ۶۰۳۷۹۹******۱۲۳۴
مبلغ: ۲,۵۰۰,۰۰۰- ریال
مانده: ۳,۰۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۰"""
    res_d = parse_bank_sms(sms_debit)
    assert res_d is not None
    assert res_d.amount_irr == 2_500_000
    assert res_d.transaction_type == "DEBIT"
    assert res_d.card_last_4 == "1234"


def test_sms_fee_does_not_hijack_grocery_category():
    """Verifies that an ordinary purchase SMS with fee is categorized by merchant, not bank_fee."""
    sms = """بانک ملت
برداشت: ۵۰۰,۰۰۰ ریال
کارمزد: ۱,۲۰۰ ریال
فروشگاه هایپرمارکت افق کوروش
مانده: ۲,۰۰۰,۰۰۰ ریال
۱۴۰۳/۰۸/۲۰"""
    res = parse_bank_sms(sms)
    assert res is not None
    assert res.amount_irr == 500_000
    assert res.fee_irr == 1_200
    assert res.detected_category_slug == "groceries"
