import logging
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from backend.app.core.database import get_db
from backend.app.models.user import User
from backend.app.models.account import Account
from backend.app.models.category import Category
from backend.app.schemas.sms import SMSParseRequest, SMSParseResponse, SMSParseAndCreateRequest
from backend.app.schemas.transaction import TransactionRead
from backend.app.api.v1.deps import get_current_user
from backend.app.services.category_utils import (
    accessible_category_clause,
    get_accessible_category,
    get_or_create_fallback_category,
)
from backend.app.services.idempotency import (
    IDEMPOTENCY_HEADER,
    begin_idempotency,
    complete_idempotency,
    compute_request_hash,
    is_duplicate_reference_error,
)
from backend.app.services.sms_parser import parse_bank_sms
from backend.app.services.ledger_engine import LedgerEngine, FinancialLedgerImbalanceError
from backend.app.api.v1.transactions import serialize_transaction
from sqlalchemy.orm import selectinload
from backend.app.models.transaction import Transaction
from backend.app.models.ledger import LedgerEntry

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/sms", tags=["sms"])


@router.post("/parse", response_model=SMSParseResponse)
async def parse_sms(
    payload: SMSParseRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    parsed = parse_bank_sms(payload.raw_sms)
    if not parsed or not parsed.is_valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="قالب پیامک بانکی شناسایی نشد یا فاقد مبلغ معتبر است."
        )

    # Attempt to match account by card_last_4 or bank name
    matched_acc_id = None
    matched_acc_name = None

    if parsed.card_last_4:
        acc_q = (
            select(Account)
            .where(
                Account.user_id == current_user.id,
                Account.card_last_4 == parsed.card_last_4,
                Account.is_active == True,
            )
            .order_by(Account.created_at.asc(), Account.id.asc())
        )
        acc_res = await db.execute(acc_q)
        acc = acc_res.scalars().first()
        if acc:
            matched_acc_id = acc.id
            matched_acc_name = acc.name

    if not matched_acc_id and parsed.bank != "UNKNOWN":
        acc_q = (
            select(Account)
            .where(
                Account.user_id == current_user.id,
                Account.bank_name == parsed.bank,
                Account.is_active == True,
            )
            .order_by(Account.created_at.asc(), Account.id.asc())
        )
        acc_res = await db.execute(acc_q)
        acc = acc_res.scalars().first()
        if acc:
            matched_acc_id = acc.id
            matched_acc_name = acc.name

    # Fallback to first active asset bank account
    if not matched_acc_id:
        acc_q = select(Account).where(
            Account.user_id == current_user.id,
            Account.account_type == "ASSET",
            Account.is_active == True
        ).order_by(Account.created_at.asc())
        acc_res = await db.execute(acc_q)
        acc = acc_res.scalars().first()
        if acc:
            matched_acc_id = acc.id
            matched_acc_name = acc.name

    # Match category by slug (user's own or global system category)
    cat_id = None
    cat_q = (
        select(Category)
        .where(
            accessible_category_clause(current_user.id),
            Category.slug == parsed.detected_category_slug,
        )
        .order_by(Category.user_id.is_(None).asc())
    )
    cat_res = await db.execute(cat_q)
    cat = cat_res.scalars().first()
    if cat:
        cat_id = cat.id

    return SMSParseResponse(
        bank=parsed.bank,
        transaction_type=parsed.transaction_type,
        amount_irr=parsed.amount_irr,
        amount_ktoman=parsed.amount_ktoman,
        fee_irr=parsed.fee_irr,
        fee_ktoman=parsed.fee_ktoman,
        balance_irr=parsed.balance_irr,
        balance_ktoman=parsed.balance_ktoman,
        jalali_date=parsed.jalali_date,
        transaction_time=parsed.transaction_time,
        card_number=parsed.card_number,
        card_last_4=parsed.card_last_4,
        account_number=parsed.account_number,
        reference_number=parsed.reference_number,
        matched_account_id=matched_acc_id,
        matched_account_name=matched_acc_name,
        detected_category_slug=parsed.detected_category_slug,
        detected_category_id=cat_id,
        description=parsed.description,
        confidence=parsed.confidence,
        is_valid=True
    )


@router.post("/parse-and-create", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def parse_and_create_transaction(
    payload: SMSParseAndCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    idempotency_key: Optional[str] = Header(default=None, alias=IDEMPOTENCY_HEADER),
):
    user_id = current_user.id
    request_hash = compute_request_hash(payload)

    # Wrap all validation, lookup, mutation, and commit so early raises roll back any claim
    try:
        claim = await begin_idempotency(
            db=db,
            user_id=user_id,
            endpoint="POST /api/v1/sms/parse-and-create",
            raw_key=idempotency_key,
            request_hash=request_hash,
        )
        if claim.replay_response is not None:
            return claim.replay_response

        parsed = parse_bank_sms(payload.raw_sms)
        if not parsed or not parsed.is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="متن پیامک نامعتبر است یا قابل پردازش نمی‌باشد."
            )

        # Determine bank account
        account_id = payload.account_id
        if not account_id:
            # Match from parse result
            if parsed.card_last_4:
                acc_res = await db.execute(
                    select(Account)
                    .where(
                        Account.user_id == current_user.id,
                        Account.card_last_4 == parsed.card_last_4,
                        Account.is_active == True,
                    )
                    .order_by(Account.created_at.asc(), Account.id.asc())
                )
                acc = acc_res.scalars().first()
                if acc:
                    account_id = acc.id

            if not account_id and parsed.bank != "UNKNOWN":
                acc_res = await db.execute(
                    select(Account)
                    .where(
                        Account.user_id == current_user.id,
                        Account.bank_name == parsed.bank,
                        Account.is_active == True,
                    )
                    .order_by(Account.created_at.asc(), Account.id.asc())
                )
                acc = acc_res.scalars().first()
                if acc:
                    account_id = acc.id

            if not account_id:
                acc_res = await db.execute(
                    select(Account).where(
                        Account.user_id == current_user.id,
                        Account.account_type == "ASSET",
                        Account.is_active == True
                    ).order_by(Account.created_at.asc())
                )
                acc = acc_res.scalars().first()
                if acc:
                    account_id = acc.id

        if not account_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="هیچ حساب بانکی فعالی برای اتصال به این پیامک یافت نشد."
            )

        # Determine category
        category = None
        if payload.category_id:
            category = await get_accessible_category(db, current_user.id, payload.category_id)
            if not category:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="دسته‌بندی یافت نشد.")

        if not category:
            c_res = await db.execute(
                select(Category)
                .where(
                    accessible_category_clause(current_user.id),
                    Category.slug == parsed.detected_category_slug,
                )
                .order_by(Category.user_id.is_(None).asc())
            )
            category = c_res.scalars().first()

        if not category:
            fallback_type = "INCOME" if parsed.transaction_type == "CREDIT" else "EXPENSE"
            fallback_slug = "salary" if fallback_type == "INCOME" else "other"
            fallback_name = "درآمد" if fallback_type == "INCOME" else "متفرقه"
            category = await get_or_create_fallback_category(
                db, current_user.id, fallback_slug, fallback_type, fallback_name
            )

        description = payload.description or parsed.description or "ثبت هوشمند پیامک بانکی"
        ref_num = parsed.reference_number.strip() or None if parsed.reference_number is not None else None

        if parsed.transaction_type == "CREDIT":
            tx = await LedgerEngine.create_quick_income(
                session=db,
                user_id=user_id,
                amount_irr=parsed.amount_irr,
                bank_account_id=account_id,
                category=category,
                description=description,
                tx_date=parsed.gregorian_date,
                source="SMS_PARSER",
                raw_sms=payload.raw_sms,
                reference_number=ref_num
            )
        else:
            tx = await LedgerEngine.create_quick_expense(
                session=db,
                user_id=user_id,
                amount_irr=parsed.amount_irr,
                bank_account_id=account_id,
                category=category,
                description=description,
                tx_date=parsed.gregorian_date,
                source="SMS_PARSER",
                raw_sms=payload.raw_sms,
                reference_number=ref_num
            )

        q = select(Transaction).options(
            selectinload(Transaction.ledger_entries).selectinload(LedgerEntry.account),
            selectinload(Transaction.category)
        ).where(Transaction.id == tx.id)
        full_tx = (await db.execute(q)).scalar_one()
        response_data = serialize_transaction(full_tx)
        complete_idempotency(
            claim.record,
            status.HTTP_201_CREATED,
            response_data.model_dump(mode="json"),
        )
        await db.commit()
        return response_data
    except HTTPException:
        await db.rollback()
        raise
    except IntegrityError as exc:
        await db.rollback()
        detail = (
            "این پیامک بانکی با شماره پیگیری مشابه قبلاً ثبت شده است."
            if is_duplicate_reference_error(exc)
            else "درخواست تکراری یا تعارض در ثبت تراکنش پیامکی رخ داد."
        )
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)
    except FinancialLedgerImbalanceError:
        await db.rollback()
        logger.warning("Ledger imbalance in SMS parse-and-create for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="سند حسابداری متوازن نیست."
        )
    except ValueError:
        await db.rollback()
        logger.warning("Invalid account or SMS transaction for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="اطلاعات حساب یا تراکنش پیامکی نامعتبر است."
        )
    except Exception:
        await db.rollback()
        logger.exception("Unexpected error in parse_and_create_transaction for user %s", user_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="خطای داخلی در ثبت تراکنش پیامکی رخ داد."
        )
