from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Protocol

from app.subscription.schemas import CheckoutPlan, PaymentProviderName


@dataclass(frozen=True)
class PaymentVerificationResult:
    valid: bool
    plan: CheckoutPlan
    external_subscription_id: str
    expires_at: datetime


class PaymentProviderPort(Protocol):
    """Port abstracting App Store, Play Billing, and Stripe checkout/restore (RNF-24)."""

    async def verify_checkout(
        self,
        *,
        user_id: str,
        plan: CheckoutPlan,
        provider: PaymentProviderName,
        now_utc: datetime,
    ) -> PaymentVerificationResult: ...

    async def verify_restore(
        self,
        *,
        user_id: str,
        provider: PaymentProviderName,
        receipt_token: str,
        now_utc: datetime,
    ) -> PaymentVerificationResult: ...


class FakePaymentProvider(PaymentProviderPort):
    """Deterministic fake payment adapter for development and automated tests."""

    async def verify_checkout(
        self,
        *,
        user_id: str,
        plan: CheckoutPlan,
        provider: PaymentProviderName,
        now_utc: datetime,
    ) -> PaymentVerificationResult:
        days = 365 if plan == "annual" else 30
        return PaymentVerificationResult(
            valid=True,
            plan=plan,
            external_subscription_id=f"{provider}_{plan}_{user_id[:8]}",
            expires_at=now_utc + timedelta(days=days),
        )

    async def verify_restore(
        self,
        *,
        user_id: str,
        provider: PaymentProviderName,
        receipt_token: str,
        now_utc: datetime,
    ) -> PaymentVerificationResult:
        is_valid = not receipt_token.startswith("invalid")
        plan: CheckoutPlan = "monthly" if "monthly" in receipt_token else "annual"
        days = 365 if plan == "annual" else 30
        return PaymentVerificationResult(
            valid=is_valid,
            plan=plan,
            external_subscription_id=f"{provider}_restored_{user_id[:8]}",
            expires_at=now_utc + timedelta(days=days),
        )


def get_payment_provider() -> PaymentProviderPort:
    return FakePaymentProvider()
