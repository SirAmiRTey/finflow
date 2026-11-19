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
