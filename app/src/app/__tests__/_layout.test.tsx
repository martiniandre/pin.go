import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { useFonts } from '@expo-google-fonts/nunito/useFonts';
import { cleanup, render, screen } from '@testing-library/react-native';
import React from 'react';

import RootLayout from '../_layout';

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('expo-router', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { Text, View } = jest.requireActual<typeof import('react-native')>('react-native');

  const MockStack = ({ children }: { children: React.ReactNode }) =>
    ReactActual.createElement(View, { testID: 'root-stack' }, children);
  MockStack.Screen = ({ name }: { name: string }) =>
    ReactActual.createElement(Text, { testID: `root-screen-${name}` }, name);

  return {
    Stack: MockStack,
  };
});

describe('RootLayout', () => {
  afterEach(async () => {
    jest.clearAllMocks();
    await cleanup();
  });

  it('loads Nunito font weights via useFonts without blocking rendering while fonts load', async () => {
    const useFontsMock = useFonts as jest.Mock;
    useFontsMock.mockReturnValueOnce([false, null]);

    await render(<RootLayout />);

    expect(useFontsMock).toHaveBeenCalledWith({
      Nunito_400Regular,
      Nunito_600SemiBold,
      Nunito_700Bold,
      Nunito_800ExtraBold,
    });
    expect(screen.getByTestId('root-stack')).toBeOnTheScreen();
    expect(screen.getByTestId('root-screen-index')).toBeOnTheScreen();
    expect(screen.getByTestId('root-screen-delete-account')).toBeOnTheScreen();
  });
});
