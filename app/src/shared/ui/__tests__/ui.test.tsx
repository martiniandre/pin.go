import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { I18nextProvider } from 'react-i18next';
import { Text } from 'react-native';

import HistoryTabScreen from '@/app/(tabs)/history';
import HomeTabScreen from '@/app/(tabs)/home';
import ProfileTabScreen from '@/app/(tabs)/profile';
import { buildDefaultConsents, buildFakeUser, FakeAccountApiClient } from '@/shared/api';
import i18n from '@/shared/i18n';
import { AppProviders } from '@/shared/providers/AppProviders';
import { theme } from '@/shared/theme/tokens';
import {
  AppModal,
  BottomTabBar,
  Button,
  Card,
  CheckboxRow,
  Chip,
  IconButton,
  ListRow,
  NoticeBanner,
  ProgressBar,
  ScreenHeader,
  SkeletonBlock,
  TextField,
} from '@/shared/ui';

function renderWithI18n(ui: React.ReactElement) {
  return render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);
}

describe('shared/ui design system components', () => {
  afterEach(async () => {
    await cleanup();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  describe('Button', () => {
    it('renders all variants with minHeight 56, token borderRadius, and fires onPress', async () => {
      const onPress = jest.fn();
      await render(
        <>
          <Button label="Entrar" variant="primary" onPress={onPress} testID="btn-primary" />
          <Button label="Google" variant="secondary" testID="btn-secondary" />
          <Button label="Excluir" variant="destructive" testID="btn-destructive" />
          <Button label="Apple" variant="apple" testID="btn-apple" />
          <Button label="Cancelar" variant="ghost" testID="btn-ghost" />
        </>,
      );

      const primary = screen.getByTestId('btn-primary');
      expect(primary).toHaveAccessibleName('Entrar');
      expect(primary).toBeEnabled();
      expect(primary).toHaveStyle({
        minHeight: theme.sizes.primaryButtonMinHeight,
        borderRadius: theme.radii.button,
        backgroundColor: theme.colors.primary,
      });
      expect(primary.props.style).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ height: expect.any(Number) })]),
      );

      expect(screen.getByTestId('btn-secondary')).toHaveStyle({
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
      });
      expect(screen.getByTestId('btn-destructive')).toHaveStyle({
        backgroundColor: theme.colors.destructive,
      });
      expect(screen.getByTestId('btn-apple')).toHaveStyle({
        backgroundColor: theme.colors.apple,
      });
      expect(screen.getByTestId('btn-ghost')).toHaveStyle({
        backgroundColor: theme.colors.transparent,
      });

      await fireEvent.press(primary);
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('renders leftIcon and handles disabled and loading states accessibly', async () => {
      const onPress = jest.fn();
      await render(
        <>
          <Button
            label="Com ícone"
            leftIcon={<Text testID="left-icon">+</Text>}
            onPress={onPress}
            testID="btn-icon"
          />
          <Button label="Desabilitado" disabled onPress={onPress} testID="btn-disabled" />
          <Button label="Entrando" loading onPress={onPress} testID="btn-loading" />
        </>,
      );

      expect(screen.getByTestId('left-icon')).toBeOnTheScreen();

      const disabledButton = screen.getByTestId('btn-disabled');
      expect(disabledButton).toBeDisabled();
      expect(disabledButton).toHaveStyle({ backgroundColor: theme.colors.disabled });
      await fireEvent.press(disabledButton);

      const loadingButton = screen.getByTestId('btn-loading');
      expect(loadingButton).toBeDisabled();
      expect(loadingButton).toBeBusy();
      expect(screen.getByTestId('btn-loading-loading')).toBeOnTheScreen();
      await fireEvent.press(loadingButton);

      expect(onPress).not.toHaveBeenCalled();
    });
  });

  describe('Card', () => {
    it('applies surface color, subtle border, radius variants, and token padding', async () => {
      await render(
        <>
          <Card testID="card-default">
            <Text>Padrão</Text>
          </Card>
          <Card radius="sm" padding="sm" testID="card-sm">
            <Text>Pequeno</Text>
          </Card>
          <Card radius="md" padding="xxl" testID="card-md">
            <Text>Médio</Text>
          </Card>
        </>,
      );

      expect(screen.getByTestId('card-default')).toHaveStyle({
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.borderSubtle,
        borderWidth: theme.sizes.borderWidthThin,
        borderRadius: theme.radii.card,
        padding: theme.spacing.lg,
      });
      expect(screen.getByTestId('card-sm')).toHaveStyle({
        borderRadius: theme.radii.cardSm,
        padding: theme.spacing.sm,
      });
      expect(screen.getByTestId('card-md')).toHaveStyle({
        borderRadius: theme.radii.cardMd,
        padding: theme.spacing.xxl,
      });
    });
  });

  describe('Chip', () => {
    it('renders status variants and enforces minHeight >= 32 for static and >= 44 for interactive', async () => {
      const onPress = jest.fn();
      await render(
        <>
          <Chip label="Animado" variant="success" testID="chip-success" />
          <Chip label="Premium" variant="premium" testID="chip-premium" />
          <Chip label="Atenção" variant="warning" testID="chip-warning" />
          <Chip label="Destaque" variant="primary" testID="chip-primary" />
          <Chip label="Agora" selected onPress={onPress} testID="chip-selected" />
          <Chip label="Ontem" onPress={onPress} testID="chip-unselected" />
        </>,
      );

      expect(screen.getByTestId('chip-success')).toHaveStyle({
        borderRadius: theme.radii.chip,
        minHeight: theme.sizes.chipMinHeight,
        backgroundColor: theme.colors.successSoft,
      });
      expect(screen.getByTestId('chip-premium')).toHaveStyle({
        backgroundColor: theme.colors.premiumSoft,
      });
      expect(screen.getByTestId('chip-warning')).toHaveStyle({
        backgroundColor: theme.colors.warningSoft,
      });
      expect(screen.getByTestId('chip-primary')).toHaveStyle({
        backgroundColor: theme.colors.primarySoft,
      });

      const selectedChip = screen.getByTestId('chip-selected');
      expect(selectedChip).toBeSelected();
      expect(selectedChip).toHaveStyle({
        minHeight: theme.sizes.minTouchTarget,
        borderWidth: theme.sizes.borderWidthSelected,
        borderColor: theme.colors.primary,
      });
      expect(screen.getByTestId('chip-selected-selected-icon')).toBeOnTheScreen();

      const unselectedChip = screen.getByTestId('chip-unselected');
      expect(unselectedChip).not.toBeSelected();
      expect(screen.queryByTestId('chip-unselected-selected-icon')).toBeNull();

      await fireEvent.press(unselectedChip);
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('TextField', () => {
    it('renders visible label, 3:1 inputBorder, minHeight 48, secureTextEntry, helper and polite error', async () => {
      const onChangeText = jest.fn();
      await render(
        <>
          <TextField
            label="Nome do pet"
            helperText="Máximo de 20 letras"
            placeholder="Ex: Pingo"
            onChangeText={onChangeText}
            testID="input-name"
          />
          <TextField label="Senha" secureTextEntry error="Senha inválida" testID="input-password" />
        </>,
      );

      expect(screen.getByText('Nome do pet')).toBeOnTheScreen();
      expect(screen.getByText('Máximo de 20 letras')).toBeOnTheScreen();

      const nameInput = screen.getByLabelText('Nome do pet');
      expect(nameInput).toHaveStyle({
        minHeight: theme.sizes.inputMinHeight,
        borderRadius: theme.radii.input,
        borderColor: theme.colors.inputBorder,
      });
      await fireEvent.changeText(nameInput, 'Bolha');
      expect(onChangeText).toHaveBeenCalledWith('Bolha');

      const passwordInput = screen.getByLabelText('Senha');
      expect(passwordInput).toHaveProp('secureTextEntry', true);
      expect(passwordInput).toHaveStyle({ borderColor: theme.colors.destructive });

      const errorText = screen.getByRole('alert');
      expect(errorText).toHaveTextContent('Senha inválida');
      expect(errorText).toHaveProp('accessibilityLiveRegion', 'polite');
    });
  });

  describe('ProgressBar', () => {
    it('exposes progressbar accessibility role, clamped values, and token colors', async () => {
      await render(
        <>
          <ProgressBar
            value={1250}
            max={2000}
            accessibilityLabel="Meta do dia"
            testID="progress-goal"
          />
          <ProgressBar
            value={250}
            max={100}
            trackVariant="border"
            accessibilityLabel="Limite"
            testID="progress-clamped"
          />
        </>,
      );

      const bar = screen.getByRole('progressbar', { name: 'Meta do dia' });
      expect(bar).toHaveAccessibilityValue({ min: 0, max: 2000, now: 1250 });
      expect(bar).toHaveStyle({ backgroundColor: theme.colors.primarySoft });
      expect(screen.getByTestId('progress-goal-fill')).toHaveStyle({
        width: '62.5%',
        backgroundColor: theme.colors.primary,
      });

      const clampedBar = screen.getByRole('progressbar', { name: 'Limite' });
      expect(clampedBar).toHaveAccessibilityValue({ min: 0, max: 100, now: 100 });
      expect(clampedBar).toHaveStyle({ backgroundColor: theme.colors.border });
      expect(screen.getByTestId('progress-clamped-fill')).toHaveStyle({ width: '100%' });
    });
  });

  describe('BottomTabBar', () => {
    it('renders 3 translated tabs, announces the selected tab, and calls onSelectTab', async () => {
      const onSelectTab = jest.fn();
      await renderWithI18n(
        <BottomTabBar activeTab="profile" onSelectTab={onSelectTab} testID="tabbar" />,
      );

      const tablist = screen.getByTestId('tabbar');
      expect(tablist).toHaveProp('accessibilityRole', 'tablist');
      expect(tablist).toHaveProp('accessibilityLabel', 'Navegação principal');
      expect(tablist).toHaveStyle({
        minHeight: theme.sizes.tabBarHeight,
      });

      const homeTab = screen.getByRole('tab', { name: 'Início' });
      const historyTab = screen.getByRole('tab', { name: 'Histórico' });
      const profileTab = screen.getByRole('tab', { name: 'Perfil' });

      expect(homeTab).not.toBeSelected();
      expect(historyTab).not.toBeSelected();
      expect(profileTab).toBeSelected();
      expect(homeTab).toHaveStyle({ minHeight: theme.sizes.minTouchTarget });
      expect(screen.getByTestId('tabbar-profile-pill')).toHaveStyle({
        backgroundColor: theme.colors.primarySoft,
      });
      expect(screen.getByTestId('tabbar-home-pill')).not.toHaveStyle({
        backgroundColor: theme.colors.primarySoft,
      });

      await fireEvent.press(historyTab);
      expect(onSelectTab).toHaveBeenCalledWith('history');
    });

    it('renders English tab labels when locale is en', async () => {
      await i18n.changeLanguage('en');
      await renderWithI18n(<BottomTabBar activeTab="home" onSelectTab={jest.fn()} />);

      expect(screen.getByRole('tab', { name: 'Home' })).toBeSelected();
      expect(screen.getByRole('tab', { name: 'History' })).not.toBeSelected();
      expect(screen.getByRole('tab', { name: 'Profile' })).not.toBeSelected();
    });
  });

  describe('IconButton', () => {
    it('renders circular 44x44 button with mandatory accessibilityLabel and respects disabled', async () => {
      const onPress = jest.fn();
      await render(
        <>
          <IconButton
            accessibilityLabel="Voltar"
            icon={<Text>{'<'}</Text>}
            onPress={onPress}
            testID="icon-btn"
          />
          <IconButton
            accessibilityLabel="Pausar"
            icon={<Text>||</Text>}
            disabled
            onPress={onPress}
            testID="icon-btn-disabled"
          />
        </>,
      );

      const activeBtn = screen.getByRole('button', { name: 'Voltar' });
      expect(activeBtn).toBeEnabled();
      expect(activeBtn).toHaveStyle({
        width: theme.sizes.minTouchTarget,
        height: theme.sizes.minTouchTarget,
        borderRadius: theme.radii.chip,
      });

      await fireEvent.press(activeBtn);
      expect(onPress).toHaveBeenCalledTimes(1);

      const disabledBtn = screen.getByRole('button', { name: 'Pausar' });
      expect(disabledBtn).toBeDisabled();
      await fireEvent.press(disabledBtn);
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('CheckboxRow', () => {
    it('announces checked state and renders scalable vector checkmark when checked', async () => {
      const onValueChange = jest.fn();
      const { rerender } = await render(
        <CheckboxRow
          checked={false}
          onValueChange={onValueChange}
          label="Aceito os Termos de Uso"
          testID="checkbox-terms"
        />,
      );

      const checkbox = screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso' });
      expect(checkbox).not.toBeChecked();
      expect(checkbox).toHaveStyle({ minHeight: theme.sizes.primaryButtonMinHeight });
      expect(screen.queryByTestId('checkbox-terms-checkmark')).toBeNull();

      await fireEvent.press(checkbox);
      expect(onValueChange).toHaveBeenCalledWith(true);

      await rerender(
        <CheckboxRow
          checked
          onValueChange={onValueChange}
          label="Aceito os Termos de Uso"
          tone="destructive"
          testID="checkbox-terms"
        />,
      );

      expect(screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso' })).toBeChecked();
      expect(screen.getByTestId('checkbox-terms-checkmark')).toBeOnTheScreen();
      expect(theme.typography.bodyMedium.fontFamily).toBe(theme.fontFamilies.semiBold);
      expect(theme.typography.button.fontFamily).toBe(theme.fontFamilies.extraBold);
    });
  });

  describe('NoticeBanner', () => {
    it('renders alert role for errors, polite live region, and >=44pt retry action', async () => {
      const onAction = jest.fn();
      await render(
        <NoticeBanner
          variant="error"
          title="Erro"
          message="Não foi possível concluir."
          actionLabel="Tentar de novo"
          onAction={onAction}
          testID="notice-error"
        />,
      );

      const alert = screen.getByRole('alert');
      expect(alert).toHaveProp('accessibilityLiveRegion', 'polite');
      const retryBtn = screen.getByRole('button', { name: 'Tentar de novo' });
      expect(retryBtn).toHaveStyle({ minHeight: theme.sizes.minTouchTarget });
      await fireEvent.press(retryBtn);
      expect(onAction).toHaveBeenCalledTimes(1);
    });
  });

  describe('ListRow', () => {
    it('renders label, value, >=56pt target, and handles press', async () => {
      const onPress = jest.fn();
      await render(
        <ListRow
          label="Aviso de saúde"
          value="Importante"
          showDivider
          onPress={onPress}
          testID="list-row"
        />,
      );

      const row = screen.getByRole('button', { name: 'Aviso de saúde, Importante' });
      expect(row).toHaveStyle({
        minHeight: theme.sizes.primaryButtonMinHeight,
        borderTopColor: theme.colors.borderSubtle,
      });
      await fireEvent.press(row);
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('ScreenHeader, AppModal, and SkeletonBlock', () => {
    it('renders back icon button, modal dialog, and static skeleton placeholder', async () => {
      const onBack = jest.fn();
      const onClose = jest.fn();
      await render(
        <>
          <ScreenHeader
            title="Excluir conta"
            onBack={onBack}
            backLabel="Voltar"
            testID="screen-header"
          />
          <AppModal
            visible
            title="Aviso"
            closeLabel="Entendi"
            onClose={onClose}
            testID="app-modal"
          >
            <Text>Conteúdo do aviso</Text>
          </AppModal>
          <SkeletonBlock accessibilityLabel="Carregando" testID="skeleton-block" />
        </>,
      );

      expect(screen.getByRole('header', { name: 'Excluir conta' })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Voltar' }));
      expect(onBack).toHaveBeenCalledTimes(1);

      expect(screen.getByText('Conteúdo do aviso')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('app-modal-close'));
      expect(onClose).toHaveBeenCalledTimes(1);

      expect(screen.getByTestId('skeleton-block')).toHaveStyle({
        backgroundColor: theme.colors.disabled,
      });
    });
  });

  describe('Tab routes', () => {
    it('renders Início, Histórico, and Perfil screens in pt-BR', async () => {
      const fakeUser = buildFakeUser({
        display_name: 'André',
        consents: buildDefaultConsents(),
        has_required_consents: true,
      });

      await render(
        <AppProviders
          apiClient={new FakeAccountApiClient({ initialUser: fakeUser })}
          initialAuthSnapshot={{ status: 'authenticated', user: fakeUser }}
        >
          <HomeTabScreen />
          <HistoryTabScreen />
          <ProfileTabScreen />
        </AppProviders>,
      );

      expect(await screen.findByRole('header', { name: 'Pingo está animado' })).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: 'Histórico' })).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: 'Perfil' })).toBeOnTheScreen();
    });
  });
});
