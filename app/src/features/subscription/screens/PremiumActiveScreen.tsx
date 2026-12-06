import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PetDrop } from '@/features/pet/components/PetDrop';
import { usePetQuery } from '@/features/water-log/hooks/useWaterLog';
import { mapErrorToTranslationKey } from '@/shared/api/client';
import { theme } from '@/shared/theme/tokens';
import { AppModal, Button, Card, NoticeBanner, TextField } from '@/shared/ui';

import { useUpdateCityMutation } from '../hooks/usePremium';

const IOS_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';
const ANDROID_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions';

export interface PremiumActiveScreenProps {
  onGoHome: () => void;
}

/**
 * Screen 18 (Premium ativo): faithful to PremiumActive.html (RF-47).
 * Requests ONLY city name (never exact coordinates).
 */
export function PremiumActiveScreen({ onGoHome }: PremiumActiveScreenProps) {
  const { t } = useTranslation();
  const petQuery = usePetQuery();
  const updateCity = useUpdateCityMutation();
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [cityInput, setCityInput] = useState('');
  const [cityError, setCityError] = useState<string | null>(null);

  const petName = petQuery.data?.name ?? 'Pingo';
  const petColor = petQuery.data?.color ?? 'blue';

  const handleSaveCity = async () => {
    setCityError(null);
    try {
      await updateCity.mutateAsync({ city: cityInput.trim() || null });
      setCityModalVisible(false);
      onGoHome();
    } catch (error) {
      setCityError(t(mapErrorToTranslationKey(error)));
    }
  };

  const handleManageStoreSubscription = () => {
    const url = Platform.OS === 'ios' ? IOS_SUBSCRIPTIONS_URL : ANDROID_SUBSCRIPTIONS_URL;
    void Linking.openURL(url);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <PetDrop state="happy" color={petColor} name={petName} event="celebrate" />
          <Text accessibilityRole="header" style={styles.title}>
            {t('premium.active.title')}
          </Text>
          <Text style={styles.subtitle}>{t('premium.active.subtitle', { name: petName })}</Text>

          <Card radius="sm" padding="lg" style={styles.benefitsCard}>
            <Text style={styles.benefitItem}>{`✓ ${t('premium.active.item1')}`}</Text>
            <Text style={styles.benefitItem}>{`✓ ${t('premium.active.item2')}`}</Text>
            <Text style={styles.benefitItem}>{`✓ ${t('premium.active.item3')}`}</Text>
          </Card>
        </View>

        <View style={styles.actions}>
          <Button
            label={t('premium.active.chooseCityButton')}
            variant="primary"
            onPress={() => setCityModalVisible(true)}
            testID="premium-active-city-button"
          />
          <Button
            label={t('premium.active.goHomeButton')}
            variant="secondary"
            onPress={onGoHome}
            testID="premium-active-home-button"
          />
          <Button
            label={t('premium.active.manageStoreButton')}
            variant="ghost"
            onPress={handleManageStoreSubscription}
            testID="premium-active-manage-store-button"
          />
        </View>
      </ScrollView>

      <AppModal
        visible={cityModalVisible}
        title={t('premium.active.cityModalTitle')}
        closeLabel={t('common.close')}
        onClose={() => setCityModalVisible(false)}
        testID="premium-city-modal"
      >
        <View style={styles.modalBody}>
          <Text style={styles.subtitle}>{t('premium.active.cityModalHint')}</Text>
          {cityError ? <NoticeBanner variant="error" message={cityError} /> : null}
          <TextField
            label={t('premium.active.cityInputLabel')}
            value={cityInput}
            onChangeText={setCityInput}
            placeholder={t('premium.active.cityPlaceholder')}
            testID="premium-city-input"
          />
          <Button
            label={t('profile.saveButton')}
            variant="primary"
            loading={updateCity.isPending}
            onPress={() => {
              void handleSaveCity();
            }}
            testID="premium-city-save"
          />
        </View>
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingTop: theme.spacing.xxl,
    paddingBottom: theme.spacing.safeBottom,
    justifyContent: 'space-between',
    gap: theme.spacing.xxl,
  },
  hero: {
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  title: {
    ...theme.typography.screenTitle,
    color: theme.colors.foreground,
    textAlign: 'center',
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.mutedForeground,
    textAlign: 'center',
  },
  benefitsCard: {
    width: '100%',
    gap: theme.spacing.sm,
  },
  benefitItem: {
    ...theme.typography.bodyMedium,
    color: theme.colors.successForeground,
  },
  actions: {
    gap: theme.spacing.smd,
  },
  modalBody: {
    gap: theme.spacing.md,
  },
});
