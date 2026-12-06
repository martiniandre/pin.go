import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { PetDrop } from '@/features/pet/components/PetDrop';
import { usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { isNetworkError, mapErrorToTranslationKey } from '@/shared/api/client';
import type { CheckoutPlan } from '@/shared/api/types';
import { useAuth } from '@/shared/providers/AuthProvider';
import { theme } from '@/shared/theme/tokens';
import { Button, Card, IconButton, NoticeBanner } from '@/shared/ui';

import { useCheckoutMutation, useRestoreSubscriptionMutation } from '../hooks/usePremium';
import {
  defaultStoreBillingPort,
  type DynamicPlanPrices,
  type StoreBillingPort,
} from '../lib/billing';

const LEGAL_TERMS_URL = 'https://martiniandre.github.io/pin.go/terms.html';
const LEGAL_PRIVACY_URL = 'https://martiniandre.github.io/pin.go/privacy.html';

export interface PaywallScreenProps {
  onClose: () => void;
  onSubscribed: () => void;
  billingPort?: StoreBillingPort;
}

function CloseIcon() {
  return (
    <Svg
      width={theme.sizes.iconMd}
      height={theme.sizes.iconMd}
      viewBox="0 0 24 24"
      fill="none"
      stroke={theme.colors.foreground}
      strokeWidth={theme.sizes.borderWidthSelected}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  );
}

/**
 * Screen 17 (Assinar Premium): faithful to Paywall.html (RF-80, RF-81, RF-83).
 * Shows only the 4 Premium features, no fake countdowns, transparent free-core guarantee.
 */
export function PaywallScreen({
  onClose,
  onSubscribed,
  billingPort = defaultStoreBillingPort,
}: PaywallScreenProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const petQuery = usePetQuery();
  const checkout = useCheckoutMutation();
  const restore = useRestoreSubscriptionMutation();
  const [selectedPlan, setSelectedPlan] = useState<CheckoutPlan>('annual');
  const [dynamicPrices, setDynamicPrices] = useState<DynamicPlanPrices>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void billingPort
      .getPlanPrices(user?.id)
      .then((prices) => {
        if (active && Object.keys(prices).length > 0) {
          setDynamicPrices(prices);
        }
      })
      .catch(() => {
        // Keep localized fallback prices if store offerings are unavailable.
      });
    return () => {
      active = false;
    };
  }, [billingPort, user?.id]);

  const petName = petQuery.data?.name ?? 'Pingo';
  const petColor = petQuery.data?.color ?? 'blue';
  const isBusy = checkout.isPending || restore.isPending;

  const features = [
    { key: 'smartReminders', title: t('premium.features.smartTitle'), body: t('premium.features.smartBody') },
    { key: 'pause', title: t('premium.features.pauseTitle'), body: t('premium.features.pauseBody') },
    { key: 'dashboard', title: t('premium.features.dashboardTitle'), body: t('premium.features.dashboardBody') },
    { key: 'cosmetics', title: t('premium.features.cosmeticsTitle'), body: t('premium.features.cosmeticsBody') },
  ];

  const handleSubscribe = async () => {
    setErrorMessage(null);
    try {
      const outcome = await billingPort.purchasePlan(selectedPlan, user?.id);
      await checkout.mutateAsync({ plan: selectedPlan, provider: outcome.provider });
      onSubscribed();
    } catch (error) {
      setErrorMessage(
        t(isNetworkError(error) ? 'errors.NETWORK_ERROR' : mapErrorToTranslationKey(error)),
      );
    }
  };

  const handleRestore = async () => {
    setErrorMessage(null);
    try {
      const outcome = await billingPort.restorePurchases(user?.id);
      await restore.mutateAsync({
        provider: outcome.provider,
        receipt_token: outcome.receiptToken ?? 'store-restore-receipt',
      });
      onSubscribed();
    } catch (error) {
      setErrorMessage(
        t(isNetworkError(error) ? 'errors.NETWORK_ERROR' : mapErrorToTranslationKey(error)),
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topRow}>
        <IconButton
          accessibilityLabel={t('common.close')}
          icon={<CloseIcon />}
          onPress={onClose}
          testID="paywall-close-button"
        />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <PetDrop
            state="happy"
            color={petColor}
            name={petName}
            event="celebrate"
            size={theme.sizes.skeletonCardHeight}
            reduceMotion
          />
          <Text accessibilityRole="header" style={styles.title}>
            {t('premium.paywall.title')}
          </Text>
          <Text style={styles.subtitle}>{t('premium.paywall.subtitle')}</Text>
        </View>

        {errorMessage ? (
          <NoticeBanner variant="error" message={errorMessage} testID="paywall-error-banner" />
        ) : null}

        <Card radius="sm" padding="lg" style={styles.featureList}>
          {features.map((item) => (
            <View key={item.key} style={styles.featureItem}>
              <Text style={styles.featureTitle}>{item.title}</Text>
              <Text style={styles.featureBody}>{item.body}</Text>
            </View>
          ))}
        </Card>

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('premium.paywall.planGroupLabel')}
          style={styles.planGroup}
        >
          {(['annual', 'monthly'] as const).map((plan) => {
            const selected = selectedPlan === plan;
            return (
              <Pressable
                key={plan}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => setSelectedPlan(plan)}
                style={[styles.planCard, selected ? styles.planCardSelected : undefined]}
                testID={`paywall-plan-${plan}`}
              >
                <View style={styles.planInfo}>
                  <Text style={styles.planName}>
                    {selected ? `✓ ${t(`premium.paywall.${plan}Title`)}` : t(`premium.paywall.${plan}Title`)}
                  </Text>
                  <Text style={styles.planHint}>{t(`premium.paywall.${plan}Hint`)}</Text>
                </View>
                <Text style={styles.planPrice}>
                  {dynamicPrices[plan] ?? t(`premium.paywall.${plan}Price`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Button
          label={t('premium.paywall.subscribeButton')}
          variant="primary"
          loading={checkout.isPending}
          disabled={isBusy}
          onPress={() => {
            void handleSubscribe();
          }}
          testID="paywall-subscribe-button"
        />

        <Text style={styles.guarantee}>{t('premium.paywall.guarantee')}</Text>
        <Text style={styles.autoRenewNotice} testID="paywall-autorenew-notice">
          {t('premium.paywall.autoRenewNotice')}
        </Text>

        <View style={styles.footerLinks}>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              void Linking.openURL(LEGAL_TERMS_URL);
            }}
            style={styles.footerLinkBtn}
            testID="paywall-terms-link"
          >
            <Text style={styles.footerLinkText}>{t('premium.paywall.termsLink')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              void Linking.openURL(LEGAL_PRIVACY_URL);
            }}
            style={styles.footerLinkBtn}
            testID="paywall-privacy-link"
          >
            <Text style={styles.footerLinkText}>{t('premium.paywall.privacyLink')}</Text>
          </Pressable>
        </View>

        <View style={styles.footerLinks}>
          <Pressable
            accessibilityRole="button"
            disabled={isBusy}
            onPress={() => {
              void handleRestore();
            }}
            style={styles.footerLinkBtn}
            testID="paywall-restore-button"
          >
            <Text style={styles.footerLinkText}>{t('premium.paywall.restoreButton')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={isBusy}
            onPress={onClose}
            style={styles.footerLinkBtn}
            testID="paywall-not-now-button"
          >
            <Text style={styles.footerLinkText}>{t('premium.paywall.notNowButton')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.md,
  },
  topRow: {
    alignItems: 'flex-end',
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.sm,
  },
  hero: {
    alignItems: 'center',
    gap: theme.spacing.xxs,
  },
  title: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  subtitle: {
    ...theme.typography.bodySmall,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  featureList: {
    gap: theme.spacing.smd,
  },
  featureItem: {
    gap: theme.spacing.xxxs,
  },
  featureTitle: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  featureBody: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  planGroup: {
    gap: theme.spacing.sm,
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: theme.sizes.primaryButtonMinHeight,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.smd,
    borderRadius: theme.radii.button,
    backgroundColor: theme.colors.surface,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.border,
    gap: theme.spacing.md,
  },
  planCardSelected: {
    backgroundColor: theme.colors.primarySoft,
    borderWidth: theme.sizes.borderWidthSelected,
    borderColor: theme.colors.primary,
  },
  planInfo: {
    flex: 1,
    gap: theme.spacing.xxs,
  },
  planName: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  planHint: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
  },
  planPrice: {
    ...theme.typography.bodyBold,
    color: theme.colors.foreground,
  },
  guarantee: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  autoRenewNotice: {
    ...theme.typography.caption,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: theme.spacing.lg,
  },
  footerLinkBtn: {
    minHeight: theme.sizes.minTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.sm,
  },
  footerLinkText: {
    ...theme.typography.label,
    color: theme.colors.link,
  },
});
