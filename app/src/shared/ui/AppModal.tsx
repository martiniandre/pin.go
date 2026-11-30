import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { theme } from '@/shared/theme/tokens';

import { Button } from './Button';

export interface AppModalProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  closeLabel: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Accessible modal dialog with backdrop dismissal, scrollable body for large fonts, and customizable footer.
 */
export function AppModal({
  visible,
  title,
  onClose,
  closeLabel,
  children,
  footer,
  style,
  testID,
}: AppModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop} accessibilityViewIsModal>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View testID={testID} style={[styles.dialog, style]}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ?? (
            <Button
              label={closeLabel}
              variant="primary"
              fullWidth
              onPress={onClose}
              testID={testID ? `${testID}-close` : undefined}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: theme.colors.modalBackdrop,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.screenHorizontal,
    paddingVertical: theme.spacing.xxl,
  },
  dialog: {
    width: '100%',
    maxWidth: theme.sizes.modalMaxWidth,
    maxHeight: '80%',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.card,
    borderWidth: theme.sizes.borderWidthThin,
    borderColor: theme.colors.borderSubtle,
    padding: theme.spacing.xxl,
    gap: theme.spacing.lg,
  },
  title: {
    ...theme.typography.sectionTitle,
    color: theme.colors.foreground,
  },
  scrollBody: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: theme.spacing.md,
  },
});
