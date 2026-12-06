import { Platform } from 'react-native';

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

interface PurchasesPackageLike {
  product?: {
    priceString?: string;
  };
}

interface PurchasesModuleLike {
  configure: (options: { apiKey: string; appUserID?: string }) => void;
  getOfferings: () => Promise<{
    current?: {
      annual?: PurchasesPackageLike | null;
      monthly?: PurchasesPackageLike | null;
    } | null;
  }>;
  purchasePackage: (pkg: unknown) => Promise<{ customerInfo?: { originalAppUserId?: string } }>;
  restorePurchases: () => Promise<{ originalAppUserId?: string }>;
}

function resolvePlatformStore(): PaymentProviderName {
  if (Platform.OS === 'android') {
    return 'google';
  }
  if (Platform.OS === 'ios') {
    return 'apple';
  }
  return 'stripe';
}

function getRevenueCatApiKey(): string | undefined {
  if (Platform.OS === 'android') {
    return process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY;
  }
  if (Platform.OS === 'ios') {
    return process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
  }
  return undefined;
}

function loadRevenueCatModule(): PurchasesModuleLike | null {
  if (Platform.OS === 'web' || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-purchases') as { default?: PurchasesModuleLike };
    return mod.default ?? (mod as unknown as PurchasesModuleLike);
  } catch {
    return null;
  }
}

/**
 * Store billing port backed by RevenueCat SDK (Play Billing / App Store IAP) when configured,
 * with safe platform-aware fallback for preview & tests (RF-80, RF-81, RNF-24).
 */
export function createStoreBillingPort(
  loadModule: () => PurchasesModuleLike | null = loadRevenueCatModule,
): StoreBillingPort {
  let configuredKey: string | null = null;

  const ensureConfigured = (userId?: string): PurchasesModuleLike | null => {
    const apiKey = getRevenueCatApiKey();
    const mod = loadModule();
    if (!apiKey || !mod) {
      return null;
    }
    if (configuredKey !== apiKey) {
      mod.configure({ apiKey, appUserID: userId });
      configuredKey = apiKey;
    }
    return mod;
  };

  return {
    resolveStoreProvider: resolvePlatformStore,

    async getPlanPrices(userId?: string): Promise<DynamicPlanPrices> {
      const purchases = ensureConfigured(userId);
      if (!purchases) {
        return {};
      }
      try {
        const offerings = await purchases.getOfferings();
        const prices: DynamicPlanPrices = {};
        const annualPrice = offerings.current?.annual?.product?.priceString;
        const monthlyPrice = offerings.current?.monthly?.product?.priceString;
        if (annualPrice) {
          prices.annual = annualPrice;
        }
        if (monthlyPrice) {
          prices.monthly = monthlyPrice;
        }
        return prices;
      } catch {
        return {};
      }
    },

    async purchasePlan(plan: CheckoutPlan, userId?: string): Promise<StorePurchaseOutcome> {
      const provider = resolvePlatformStore();
      const purchases = ensureConfigured(userId);
      if (purchases) {
        const offerings = await purchases.getOfferings();
        const pkg = plan === 'annual' ? offerings.current?.annual : offerings.current?.monthly;
        if (pkg) {
          const result = await purchases.purchasePackage(pkg);
          return {
            provider,
            receiptToken: result.customerInfo?.originalAppUserId ?? userId,
          };
        }
      }
      return { provider };
    },

    async restorePurchases(userId?: string): Promise<StorePurchaseOutcome> {
      const provider = resolvePlatformStore();
      const purchases = ensureConfigured(userId);
      if (purchases) {
        const info = await purchases.restorePurchases();
        return {
          provider,
          receiptToken: info.originalAppUserId ?? userId ?? 'store-restore-receipt',
        };
      }
      return {
        provider,
        receiptToken: userId ?? 'store-restore-receipt',
      };
    },
  };
}

export const defaultStoreBillingPort = createStoreBillingPort();
