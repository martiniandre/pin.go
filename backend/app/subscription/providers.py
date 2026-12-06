from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Protocol

import httpx

from app.core.config import settings
from app.core.logging import get_logger
from app.subscription.schemas import CheckoutPlan, PaymentProviderName

logger = get_logger("subscription.payments")

REVENUECAT_API_BASE = "https://api.revenuecat.com/v1"


@dataclass(frozen=True)
class PaymentVerificationResult:
    valid: bool
    plan: CheckoutPlan
    external_subscription_id: str
    expires_at: datetime


class PaymentProviderPort(Protocol):
    """Port abstracting App Store, Play Billing, RevenueCat, and Stripe verification (RNF-24)."""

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


class RevenueCatPaymentProvider(PaymentProviderPort):
    """Production payment adapter verifying Apple/Google entitlements via RevenueCat REST API."""

    def __init__(
        self,
        *,
        api_key: str,
        entitlement_id: str = "premium",
        base_url: str = REVENUECAT_API_BASE,
        timeout_seconds: float = 5.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._entitlement_id = entitlement_id
        self._base_url = base_url.rstrip("/")
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    async def _fetch_entitlement(
        self,
        *,
        user_id: str,
        fallback_plan: CheckoutPlan,
        now_utc: datetime,
    ) -> PaymentVerificationResult:
        url = f"{self._base_url}/subscribers/{user_id}"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Accept": "application/json",
        }
        try:
            async with httpx.AsyncClient(
                timeout=self._timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.get(url, headers=headers)
                response.raise_for_status()
                body = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning(
                "subscription.revenuecat.verify_failed",
                extra={"error_type": type(exc).__name__},
            )
            return PaymentVerificationResult(
                valid=False,
                plan=fallback_plan,
                external_subscription_id="",
                expires_at=now_utc,
            )

        subscriber = body.get("subscriber") if isinstance(body, dict) else None
        entitlements = subscriber.get("entitlements") if isinstance(subscriber, dict) else None
        entitlement = (
            entitlements.get(self._entitlement_id) if isinstance(entitlements, dict) else None
        )
        if not isinstance(entitlement, dict):
            return PaymentVerificationResult(
                valid=False,
                plan=fallback_plan,
                external_subscription_id="",
                expires_at=now_utc,
            )

        expires_raw = entitlement.get("expires_date")
        product_id = str(entitlement.get("product_identifier") or "")
        inferred_plan: CheckoutPlan = "monthly" if "monthly" in product_id.lower() else "annual"
        if isinstance(expires_raw, str):
            try:
                expires_at = datetime.fromisoformat(expires_raw.replace("Z", "+00:00"))
                if expires_at.tzinfo is None:
                    expires_at = expires_at.replace(tzinfo=UTC)
            except ValueError:
                return PaymentVerificationResult(
                    valid=False,
                    plan=inferred_plan,
                    external_subscription_id="",
                    expires_at=now_utc,
                )
        else:
            expires_at = now_utc + timedelta(days=365)

        active = expires_at > now_utc
        return PaymentVerificationResult(
            valid=active,
            plan=inferred_plan,
            external_subscription_id=product_id or f"rc_{user_id[:8]}",
            expires_at=expires_at,
        )

    async def verify_checkout(
        self,
        *,
        user_id: str,
        plan: CheckoutPlan,
        provider: PaymentProviderName,
        now_utc: datetime,
    ) -> PaymentVerificationResult:
        _ = provider
        return await self._fetch_entitlement(
            user_id=user_id,
            fallback_plan=plan,
            now_utc=now_utc,
        )

    async def verify_restore(
        self,
        *,
        user_id: str,
        provider: PaymentProviderName,
        receipt_token: str,
        now_utc: datetime,
    ) -> PaymentVerificationResult:
        _ = (provider, receipt_token)
        return await self._fetch_entitlement(
            user_id=user_id,
            fallback_plan="annual",
            now_utc=now_utc,
        )


class DisabledPaymentProvider(PaymentProviderPort):
    """Fail-closed payment adapter used in production when no billing provider is configured."""

    async def verify_checkout(
        self,
        *,
        user_id: str,
        plan: CheckoutPlan,
        provider: PaymentProviderName,
        now_utc: datetime,
    ) -> PaymentVerificationResult:
        _ = (user_id, provider)
        logger.warning("subscription.payment_provider.not_configured")
        return PaymentVerificationResult(
            valid=False,
            plan=plan,
            external_subscription_id="",
            expires_at=now_utc,
        )

    async def verify_restore(
        self,
        *,
        user_id: str,
        provider: PaymentProviderName,
        receipt_token: str,
        now_utc: datetime,
    ) -> PaymentVerificationResult:
        _ = (user_id, provider, receipt_token)
        logger.warning("subscription.payment_provider.not_configured")
        return PaymentVerificationResult(
            valid=False,
            plan="annual",
            external_subscription_id="",
            expires_at=now_utc,
        )


def get_payment_provider() -> PaymentProviderPort:
    if settings.app_env in {"development", "test"}:
        return FakePaymentProvider()
    if settings.revenuecat_api_key:
        return RevenueCatPaymentProvider(api_key=settings.revenuecat_api_key)
    return DisabledPaymentProvider()
