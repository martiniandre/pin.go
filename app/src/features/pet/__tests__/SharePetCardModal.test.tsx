import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Share } from 'react-native';

import { SharePetCardModal } from '@/features/pet';
import { AppProviders } from '@/shared/providers/AppProviders';

describe('SharePetCardModal (RF-60)', () => {
  it('renders guilt-free pet card without volume and invokes Share.share', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });

    await render(
      <AppProviders initialAuthSnapshot={{ status: 'unauthenticated', user: null }}>
        <SharePetCardModal
          visible
          petName="Pingo"
          petColor="teal"
          petState="happy"
          lives={3}
          maxLives={4}
          streak={5}
          onClose={jest.fn()}
        />
      </AppProviders>,
    );

    expect(screen.getByTestId('share-pet-card-preview')).toBeOnTheScreen();
    expect(screen.getByText('Pingo')).toBeOnTheScreen();
    expect(screen.getByText('5 dias seguidos')).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('share-pet-card-submit'));

    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Pingo no pin.go',
          message: expect.stringContaining('5 dias seguidos'),
        }),
      );
    });
    expect(shareSpy.mock.calls[0]?.[0]?.message).not.toMatch(/ml|peso|kg/i);
    shareSpy.mockRestore();
  });
});
