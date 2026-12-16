import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { DEFAULT_MAX_LIVES } from '@/features/pet/types';
import { theme } from '@/shared/theme/tokens';

const HEART_PATH = 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z';

export interface HeartsBarProps {
  lives: number;
  maxLives?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Displays the pet's remaining lives with filled and 3:1 outline hearts matching Home.html.
 */
export const HeartsBar = React.memo(function HeartsBar({
  lives,
  maxLives = DEFAULT_MAX_LIVES,
  style,
  testID = 'hearts-bar',
}: HeartsBarProps) {
  const { t } = useTranslation();
  const safeMaxLives = Math.max(1, Math.floor(maxLives));
  const clampedLives = Math.min(Math.max(0, Math.floor(lives)), safeMaxLives);
  const label = t('pet.accessibility.livesLabel', {
    lives: clampedLives,
    maxLives: safeMaxLives,
  });

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      testID={testID}
      style={[styles.row, style]}
    >
      {Array.from({ length: safeMaxLives }, (_, index) => {
        const isFilled = index < clampedLives;
        return (
          <Svg
            key={index}
            width={theme.sizes.heartIcon}
            height={theme.sizes.heartIcon}
            viewBox="0 0 24 24"
            testID={isFilled ? `heart-filled-${index}` : `heart-empty-${index}`}
          >
            <Path
              d={HEART_PATH}
              fill={isFilled ? theme.colors.heart : 'none'}
              stroke={isFilled ? 'none' : theme.colors.heartEmpty}
              strokeWidth={isFilled ? 0 : theme.sizes.borderWidthSelected}
              testID={isFilled ? `heart-filled-path-${index}` : `heart-empty-path-${index}`}
            />
          </Svg>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
  },
});
