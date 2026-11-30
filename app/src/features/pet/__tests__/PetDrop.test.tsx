import { cleanup, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { I18nextProvider } from 'react-i18next';
import { AccessibilityInfo, Animated, processColor } from 'react-native';

import { HeartsBar, PET_COLORS, PET_STATES, PetDrop, type PetState } from '@/features/pet';
import i18n from '@/shared/i18n';
import { theme } from '@/shared/theme/tokens';

function renderWithI18n(ui: React.ReactElement) {
  return render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>);
}

describe('features/pet components', () => {
  afterEach(async () => {
    await cleanup();
    jest.restoreAllMocks();
    if (i18n.language !== 'pt-BR') {
      await i18n.changeLanguage('pt-BR');
    }
  });

  describe('PetDrop', () => {
    it.each<[PetState, string, string]>([
      ['happy', 'Pingo animado', 'pet-drop-face-happy'],
      ['tired', 'Pingo cansado', 'pet-drop-face-tired'],
      ['sleepy', 'Pingo sonolento', 'pet-drop-face-sleepy'],
      ['fainted', 'Pingo desmaiado', 'pet-drop-face-fainted'],
      ['paused', 'Pingo pausado', 'pet-drop-face-paused'],
    ])(
      'renders state %s with accessible label "%s" and state-specific illustration',
      async (state, expectedLabel, faceTestId) => {
        await renderWithI18n(<PetDrop state={state} color="blue" name="Pingo" reduceMotion />);

        const petDrop = screen.getByRole('image', { name: expectedLabel });
        expect(petDrop).toBeOnTheScreen();
        expect(screen.getByTestId('pet-drop')).toBe(petDrop);
        expect(screen.getByTestId(`pet-drop-state-${state}`)).toBeOnTheScreen();
        expect(screen.getByTestId(faceTestId)).toBeOnTheScreen();

        if (state === 'happy') {
          expect(screen.getByTestId('pet-drop-sparkles')).toBeOnTheScreen();
        }
        if (state === 'paused') {
          expect(screen.getByTestId('pet-drop-nightcap')).toBeOnTheScreen();
          expect(screen.getByTestId('pet-drop-zzz')).toBeOnTheScreen();
        }
        if (state === 'sleepy' || state === 'fainted') {
          expect(screen.getByTestId('pet-drop-zzz')).toBeOnTheScreen();
        }
      },
    );

    it.each(PET_COLORS)('renders pet color token for %s', async (petColor) => {
      await renderWithI18n(<PetDrop state="happy" color={petColor} name="Bolha" reduceMotion />);

      expect(screen.getByTestId('pet-drop-body')).toHaveProp('fill', {
        type: 0,
        payload: processColor(theme.colors.petColors[petColor]),
      });
    });

    it('renders English accessibilityLabel when locale is en', async () => {
      await i18n.changeLanguage('en');
      await renderWithI18n(
        <>
          {PET_STATES.map((state) => (
            <PetDrop
              key={state}
              state={state}
              color="teal"
              name="Pingo"
              reduceMotion
              testID={`pet-drop-${state}`}
            />
          ))}
        </>,
      );

      expect(screen.getByRole('image', { name: 'Pingo happy' })).toBeOnTheScreen();
      expect(screen.getByRole('image', { name: 'Pingo tired' })).toBeOnTheScreen();
      expect(screen.getByRole('image', { name: 'Pingo sleepy' })).toBeOnTheScreen();
      expect(screen.getByRole('image', { name: 'Pingo fainted' })).toBeOnTheScreen();
      expect(screen.getByRole('image', { name: 'Pingo paused' })).toBeOnTheScreen();
    });

    it('renders celebrate, wake_up, and calm visual event overlays', async () => {
      const { rerender } = await renderWithI18n(
        <PetDrop state="happy" color="blue" name="Pingo" event="celebrate" reduceMotion />,
      );

      expect(screen.getByRole('image', { name: 'Pingo comemorando' })).toBeOnTheScreen();
      expect(screen.getByTestId('pet-drop-event-celebrate')).toBeOnTheScreen();
      expect(screen.getByTestId('pet-drop-face-happy')).toBeOnTheScreen();

      await rerender(
        <I18nextProvider i18n={i18n}>
          <PetDrop state="happy" color="lilac" name="Pingo" event="wake_up" reduceMotion />
        </I18nextProvider>,
      );
      expect(screen.getByRole('image', { name: 'Pingo acordando' })).toBeOnTheScreen();
      expect(screen.getByTestId('pet-drop-event-wake_up')).toBeOnTheScreen();
      expect(screen.getByTestId('pet-drop-face-happy')).toBeOnTheScreen();

      await rerender(
        <I18nextProvider i18n={i18n}>
          <PetDrop state="happy" color="orange" name="Pingo" event="calm" reduceMotion />
        </I18nextProvider>,
      );
      expect(screen.getByRole('image', { name: 'Pingo tranquilo' })).toBeOnTheScreen();
      expect(screen.getByTestId('pet-drop-event-calm')).toBeOnTheScreen();
      expect(screen.getByTestId('pet-drop-face-calm')).toBeOnTheScreen();
    });

    it('runs subtle bounce animation when happy without reduceMotion and stays static when reduceMotion=true', async () => {
      const startSpy = jest.fn();
      const stopSpy = jest.fn();
      const loopSpy = jest.spyOn(Animated, 'loop').mockReturnValue({
        start: startSpy,
        stop: stopSpy,
        reset: jest.fn(),
      });

      const { rerender } = await renderWithI18n(
        <PetDrop state="happy" color="blue" name="Pingo" reduceMotion={false} />,
      );

      expect(loopSpy).toHaveBeenCalledTimes(1);
      expect(startSpy).toHaveBeenCalledTimes(1);

      loopSpy.mockClear();
      startSpy.mockClear();

      await rerender(
        <I18nextProvider i18n={i18n}>
          <PetDrop state="happy" color="blue" name="Pingo" reduceMotion />
        </I18nextProvider>,
      );

      expect(stopSpy).toHaveBeenCalled();
      expect(loopSpy).not.toHaveBeenCalled();
      expect(startSpy).not.toHaveBeenCalled();
      expect(screen.getByTestId('pet-drop-state-happy')).not.toHaveStyle({
        transform: expect.anything(),
      });
    });

    it('reads AccessibilityInfo.isReduceMotionEnabled when reduceMotion prop is omitted', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      const addListenerSpy = jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockReturnValue({ remove: jest.fn() } as ReturnType<
          typeof AccessibilityInfo.addEventListener
        >);
      const loopSpy = jest.spyOn(Animated, 'loop');

      await renderWithI18n(<PetDrop state="happy" color="blue" name="Pingo" />);

      await waitFor(() => {
        expect(screen.getByTestId('pet-drop-state-happy')).not.toHaveStyle({
          transform: expect.anything(),
        });
      });
      expect(addListenerSpy).toHaveBeenCalledWith('reduceMotionChanged', expect.any(Function));
      expect(loopSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('HeartsBar', () => {
    it.each<[number, number, number]>([
      [0, 0, 4],
      [2, 2, 2],
      [3, 3, 1],
      [4, 4, 0],
    ])(
      'renders %s lives with %s filled hearts and %s empty hearts',
      async (lives, expectedFilled, expectedEmpty) => {
        await renderWithI18n(<HeartsBar lives={lives} />);

        const bar = screen.getByRole('image', { name: `${lives} de 4 vidas` });
        expect(bar).toBeOnTheScreen();

        const filledHearts = screen.queryAllByTestId(/^heart-filled-\d+$/);
        const emptyHearts = screen.queryAllByTestId(/^heart-empty-\d+$/);
        const filledPaths = screen.queryAllByTestId(/^heart-filled-path-/);
        const emptyPaths = screen.queryAllByTestId(/^heart-empty-path-/);
        expect(filledHearts).toHaveLength(expectedFilled);
        expect(emptyHearts).toHaveLength(expectedEmpty);

        filledPaths.forEach((path) => {
          expect(path).toHaveProp('fill', {
            type: 0,
            payload: processColor(theme.colors.heart),
          });
        });
        emptyPaths.forEach((path) => {
          expect(path).toHaveProp('stroke', {
            type: 0,
            payload: processColor(theme.colors.heartEmpty),
          });
        });
      },
    );

    it('translates lives accessibilityLabel in English and clamps out-of-range values', async () => {
      await i18n.changeLanguage('en');
      await renderWithI18n(<HeartsBar lives={7} maxLives={4} />);

      expect(screen.getByRole('image', { name: '4 of 4 lives' })).toBeOnTheScreen();
      expect(screen.queryAllByTestId(/^heart-filled-\d+$/)).toHaveLength(4);
      expect(screen.queryAllByTestId(/^heart-empty-\d+$/)).toHaveLength(0);
    });
  });
});
