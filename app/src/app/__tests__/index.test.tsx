import { render, screen } from '@testing-library/react-native';
import React from 'react';
import { I18nextProvider } from 'react-i18next';

import i18n from '@/shared/i18n';

import IndexScreen from '../index';

describe('IndexScreen', () => {
  it('renders the pin.go brand name', async () => {
    await render(
      <I18nextProvider i18n={i18n}>
        <IndexScreen />
      </I18nextProvider>,
    );
    expect(screen.getByText('pin.go')).toBeTruthy();
  });
});
