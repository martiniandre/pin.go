import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Share } from 'react-native';

import { SharePetCardModal } from '@/features/pet';
import { createShareCardPort, type ShareCardViewHandle } from '@/features/pet/lib/shareCardImage';
import { AppProviders } from '@/shared/providers/AppProviders';

describe('SharePetCardModal (RF-60)', () => {
  it('renders guilt-free pet card without volume and invokes fallback Share.share in test env', async () => {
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

  it('captures the card as PNG and shares the image file via expo-sharing when available', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    const captureRef = jest.fn().mockResolvedValue('file:///tmp/pingo-card.png');
    const isAvailableAsync = jest.fn().mockResolvedValue(true);
    const shareAsync = jest.fn().mockResolvedValue(undefined);

    const port = createShareCardPort(
      () => ({ captureRef }),
      () => ({ isAvailableAsync, shareAsync }),
    );
    const viewRef = { current: {} as ShareCardViewHandle };

    await port.shareCard(viewRef, {
      dialogTitle: 'Pingo no pin.go',
      fallbackTitle: 'Pingo no pin.go',
      fallbackMessage: 'Pingo está firme há 5 dias seguidos no pin.go!',
    });

    expect(captureRef).toHaveBeenCalledWith(viewRef, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
    });
    expect(shareAsync).toHaveBeenCalledWith('file:///tmp/pingo-card.png', {
      mimeType: 'image/png',
      dialogTitle: 'Pingo no pin.go',
      UTI: 'public.png',
    });
    expect(shareSpy).not.toHaveBeenCalled();
    shareSpy.mockRestore();
  });

  it('falls back to text sharing if PNG capture fails', async () => {
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    const captureRef = jest.fn().mockRejectedValue(new Error('capture failed'));
    const isAvailableAsync = jest.fn().mockResolvedValue(true);
    const shareAsync = jest.fn().mockResolvedValue(undefined);

    const port = createShareCardPort(
      () => ({ captureRef }),
      () => ({ isAvailableAsync, shareAsync }),
    );
    const viewRef = { current: {} as ShareCardViewHandle };

    await port.shareCard(viewRef, {
      dialogTitle: 'Pingo no pin.go',
      fallbackTitle: 'Pingo no pin.go',
      fallbackMessage: 'Pingo está firme há 5 dias seguidos no pin.go!',
    });

    expect(shareAsync).not.toHaveBeenCalled();
    expect(shareSpy).toHaveBeenCalledWith({
      title: 'Pingo no pin.go',
      message: 'Pingo está firme há 5 dias seguidos no pin.go!',
    });
    shareSpy.mockRestore();
  });
});
