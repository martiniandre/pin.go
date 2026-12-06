import type { CheckoutPlan, PaymentProviderName } from '@/shared/api/types';

export interface StorePurchaseOutcome {
  provider: PaymentProviderName;
  receiptToken?: string;
}

export type DynamicPlanPrices = Partial<Record<CheckoutPlan, string>>;

export interface StoreBillingPort {
  resolveStoreProvider(): PaymentProviderName;
  getPlanPrices(userId?: string): Promise<DynamicPlanPrices>;
  purchasePlan(plan: CheckoutPlan, userId?: string): Promise<StorePurchaseOutcome>;
  restorePurchases(userId?: string): Promise<StorePurchaseOutcome>;
}

/**
 * Web-safe billing shim: avoids bundling native react-native-purchases into the web output.
 */
export function createStoreBillingPort(): StoreBillingPort {
  return {
    resolveStoreProvider: () => 'stripe',
    async getPlanPrices(): Promise<DynamicPlanPrices> {
      return {};
    },
    async purchasePlan(): Promise<StorePurchaseOutcome> {
      return { provider: 'stripe' };
    },
    async restorePurchases(userId?: string): Promise<StorePurchaseOutcome> {
      return {
        provider: 'stripe',
        receiptToken: userId ?? 'store-restore-receipt',
      };
    },
  };
}

export const defaultStoreBillingPort = createStoreBillingPort();
