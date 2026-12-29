from fastapi import APIRouter
from backend.app.api.v1.auth import router as auth_router
from backend.app.api.v1.accounts import router as accounts_router
from backend.app.api.v1.categories import router as categories_router
from backend.app.api.v1.transactions import router as transactions_router
from backend.app.api.v1.sms import router as sms_router
from backend.app.api.v1.ledger import router as ledger_router
from backend.app.api.v1.debts import router as debts_router
from backend.app.api.v1.budgets import router as budgets_router
from backend.app.api.v1.analytics import router as analytics_router
from backend.app.api.v1.alerts import router as alerts_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(accounts_router)
api_router.include_router(categories_router)
api_router.include_router(transactions_router)
api_router.include_router(sms_router)
api_router.include_router(ledger_router)
api_router.include_router(debts_router)
api_router.include_router(budgets_router)
api_router.include_router(analytics_router)
api_router.include_router(alerts_router)
