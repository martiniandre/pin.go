import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { PetColor, PetState, PetVisualEvent } from '@/features/pet/types';
import type { PetAccessory, PetScene } from '@/shared/api/types';
import { theme } from '@/shared/theme/tokens';

const DROP_BODY_PATH = 'M100 18 C88 42 42 92 42 128 A58 58 0 0 0 158 128 C158 92 112 42 100 18Z';
const PUDDLE_BODY_PATH =
  'M22 162 C22 130 60 128 100 128 C140 128 178 130 178 162 C178 178 150 184 100 184 C50 184 22 178 22 162Z';
const SPARKLE_STAR_PATH = 'M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3Z';

const BOUNCE_DURATION_MS = 900;

export interface PetDropProps {
  state: PetState;
  color: PetColor;
  name: string;
  scene?: PetScene;
  accessory?: PetAccessory;
  event?: PetVisualEvent;
  size?: number;
  reduceMotion?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function SceneBackdrop({ scene }: { scene: PetScene }) {
  if (scene === 'beach') {
    return (
      <G testID="pet-scene-beach">
        <Rect x="4" y="4" width="192" height="192" rx="32" fill={theme.colors.petScenes.beachBg} />
        <Circle cx="158" cy="42" r="18" fill={theme.colors.petScenes.beachSun} />
        <Path
          d="M4 166 Q100 150 196 166 L196 196 L4 196 Z"
          fill={theme.colors.petScenes.beachSand}
        />
      </G>
    );
  }
  if (scene === 'forest') {
    return (
      <G testID="pet-scene-forest">
        <Rect x="4" y="4" width="192" height="192" rx="32" fill={theme.colors.petScenes.forestBg} />
        <Circle cx="46" cy="176" r="54" fill={theme.colors.petScenes.forestHill} opacity={0.65} />
        <Circle cx="156" cy="178" r="60" fill={theme.colors.petScenes.forestHill} opacity={0.8} />
      </G>
    );
  }
  if (scene === 'night') {
    return (
      <G testID="pet-scene-night">
        <Rect x="4" y="4" width="192" height="192" rx="32" fill={theme.colors.petScenes.nightBg} />
        <Circle cx="36" cy="42" r="3" fill={theme.colors.petScenes.nightStar} />
        <Circle cx="164" cy="36" r="3.5" fill={theme.colors.petScenes.nightStar} />
        <Circle cx="154" cy="70" r="2.2" fill={theme.colors.petScenes.nightStar} />
        <Circle cx="44" cy="84" r="2.2" fill={theme.colors.petScenes.nightStar} />
      </G>
    );
  }
  return null;
}

function AccessoryOverlay({ accessory }: { accessory: PetAccessory }) {
  if (accessory === 'sunglasses') {
    return (
      <G testID="pet-accessory-sunglasses">
        <Rect
          x="67"
          y="112"
          width="28"
          height="16"
          rx="6"
          fill={theme.colors.petAccessories.sunglasses}
        />
        <Rect
          x="105"
          y="112"
          width="28"
          height="16"
          rx="6"
          fill={theme.colors.petAccessories.sunglasses}
        />
        <Path
          d="M95 119 H105"
          stroke={theme.colors.petAccessories.sunglasses}
          strokeWidth={4}
          strokeLinecap="round"
        />
      </G>
    );
  }
  if (accessory === 'hat') {
    return (
      <G testID="pet-accessory-hat">
        <Ellipse
          cx="100"
          cy="44"
          rx="36"
          ry="8"
          fill={theme.colors.petAccessories.hat}
          stroke={theme.colors.petStroke}
          strokeWidth={3}
        />
        <Path
          d="M78 42 C80 20 120 20 122 42 Z"
          fill={theme.colors.petAccessories.hat}
          stroke={theme.colors.petStroke}
          strokeWidth={3}
        />
        <Path
          d="M80 38 H120"
          stroke={theme.colors.petAccessories.hatBand}
          strokeWidth={4}
          strokeLinecap="round"
        />
      </G>
    );
  }
  if (accessory === 'scarf') {
    return (
      <G testID="pet-accessory-scarf">
        <Path
          d="M64 162 Q100 178 136 162 Q132 176 100 182 Q68 176 64 162 Z"
          fill={theme.colors.petAccessories.scarf}
          stroke={theme.colors.petStroke}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <Path
          d="M114 168 L128 190 L114 192 L106 174 Z"
          fill={theme.colors.petAccessories.scarf}
          stroke={theme.colors.petStroke}
          strokeWidth={3}
          strokeLinejoin="round"
        />
      </G>
    );
  }
  return null;
}

function DropShell({
  fillColor,
  fillOpacity = 1,
  children,
}: {
  fillColor: string;
  fillOpacity?: number;
  children: React.ReactNode;
}) {
  return (
    <G>
      <Path
        d={DROP_BODY_PATH}
        fill={fillColor}
        fillOpacity={fillOpacity}
        stroke={theme.colors.petStroke}
        strokeWidth={4}
        strokeLinejoin="round"
        testID="pet-drop-body"
      />
      <Ellipse
        cx="70"
        cy="100"
        rx="8"
        ry="17"
        fill={theme.colors.surface}
        opacity={0.55}
        transform="rotate(24 70 100)"
      />
      {children}
    </G>
  );
}

function HappyFace() {
  return (
    <G testID="pet-drop-face-happy">
      <Path
        d="M74 122 q9 -11 18 0 M108 122 q9 -11 18 0"
        stroke={theme.colors.petStroke}
        strokeWidth={5}
        fill="none"
        strokeLinecap="round"
      />
      <Path d="M86 138 Q100 158 114 138 Z" fill={theme.colors.petStroke} />
      <Path d="M93 146 q7 6 14 0" fill={theme.colors.petTongue} />
      <Circle cx="66" cy="138" r="7" fill={theme.colors.petCheek} />
      <Circle cx="134" cy="138" r="7" fill={theme.colors.petCheek} />
    </G>
  );
}

function CalmFace() {
  return (
    <G testID="pet-drop-face-calm">
      <Circle cx="83" cy="122" r="5.5" fill={theme.colors.petStroke} />
      <Circle cx="117" cy="122" r="5.5" fill={theme.colors.petStroke} />
      <Path
        d="M90 142 q10 8 20 0"
        stroke={theme.colors.petStroke}
        strokeWidth={4.5}
        fill="none"
        strokeLinecap="round"
      />
      <Circle cx="66" cy="138" r="7" fill={theme.colors.petCheek} />
      <Circle cx="134" cy="138" r="7" fill={theme.colors.petCheek} />
    </G>
  );
}

function TiredFace() {
  return (
    <G testID="pet-drop-face-tired">
      <Path
        d="M74 120 h18 M108 120 h18"
        stroke={theme.colors.petStroke}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <Path
        d="M76 126 q7 5 14 0 M110 126 q7 5 14 0"
        stroke={theme.colors.petStroke}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d="M90 146 q10 -5 20 0"
        stroke={theme.colors.petStroke}
        strokeWidth={4.5}
        fill="none"
        strokeLinecap="round"
      />
      <Path
        d="M148 92 q6 10 0 14 q-6 -4 0 -14z"
        fill={theme.colors.petSweat}
        stroke={theme.colors.petStroke}
        strokeWidth={2}
      />
    </G>
  );
}

function SleepyFace() {
  return (
    <G testID="pet-drop-face-sleepy">
      <Path
        d="M74 122 q9 9 18 0 M108 122 q9 9 18 0"
        stroke={theme.colors.petStroke}
        strokeWidth={5}
        fill="none"
        strokeLinecap="round"
      />
      <Ellipse cx="100" cy="146" rx="5.5" ry="6.5" fill={theme.colors.petStroke} />
    </G>
  );
}

function PausedNightcap() {
  return (
    <G testID="pet-drop-nightcap">
      <Path
        d="M66 70 Q100 26 134 70 Z"
        fill={theme.colors.petNightcap}
        stroke={theme.colors.petStroke}
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
      <Path
        d="M100 34 Q132 18 150 34"
        stroke={theme.colors.petNightcap}
        strokeWidth={10}
        fill="none"
        strokeLinecap="round"
      />
      <Circle
        cx="154"
        cy="38"
        r="10"
        fill={theme.colors.surface}
        stroke={theme.colors.petStroke}
        strokeWidth={3}
      />
    </G>
  );
}

function SleepZzz({
  ySmall = 96,
  yLarge = 74,
  xSmall = 152,
  xLarge = 166,
}: {
  ySmall?: number;
  yLarge?: number;
  xSmall?: number;
  xLarge?: number;
}) {
  return (
    <G testID="pet-drop-zzz">
      <SvgText
        x={xSmall}
        y={ySmall}
        fontSize="20"
        fontWeight="800"
        fill={theme.colors.petSleepText}
      >
        z
      </SvgText>
      <SvgText
        x={xLarge}
        y={yLarge}
        fontSize="26"
        fontWeight="800"
        fill={theme.colors.petSleepText}
      >
        z
      </SvgText>
    </G>
  );
}

function HappySparkles() {
  return (
    <G testID="pet-drop-sparkles">
      <Path
        transform="translate(34 70) scale(1)"
        d={SPARKLE_STAR_PATH}
        fill={theme.colors.petSparkle}
      />
      <Path
        transform="translate(166 84) scale(0.8)"
        d={SPARKLE_STAR_PATH}
        fill={theme.colors.petSparkle}
      />
      <Path
        transform="translate(150 44) scale(0.6)"
        d={SPARKLE_STAR_PATH}
        fill={theme.colors.petSparkle}
      />
    </G>
  );
}

function CelebrateConfetti() {
  return (
    <G testID="pet-drop-event-celebrate">
      <Rect
        x="30"
        y="60"
        width="10"
        height="5"
        rx="1.5"
        fill={theme.colors.confettiYellow}
        transform="rotate(20 30 60)"
      />
      <Rect
        x="164"
        y="50"
        width="10"
        height="5"
        rx="1.5"
        fill={theme.colors.confettiRed}
        transform="rotate(-25 164 50)"
      />
      <Rect
        x="44"
        y="150"
        width="10"
        height="5"
        rx="1.5"
        fill={theme.colors.confettiGreen}
        transform="rotate(35 44 150)"
      />
      <Rect
        x="170"
        y="140"
        width="10"
        height="5"
        rx="1.5"
        fill={theme.colors.confettiPurple}
        transform="rotate(10 170 140)"
      />
      <Rect x="150" y="22" width="10" height="5" rx="1.5" fill={theme.colors.confettiGreen} />
      <Rect
        x="52"
        y="26"
        width="10"
        height="5"
        rx="1.5"
        fill={theme.colors.confettiRed}
        transform="rotate(45 52 26)"
      />
      <Rect
        x="24"
        y="106"
        width="10"
        height="5"
        rx="1.5"
        fill={theme.colors.confettiPurple}
        transform="rotate(-15 24 106)"
      />
      <Rect
        x="178"
        y="98"
        width="10"
        height="5"
        rx="1.5"
        fill={theme.colors.confettiYellow}
        transform="rotate(30 178 98)"
      />
    </G>
  );
}

function WakeUpSparkles() {
  return (
    <G testID="pet-drop-event-wake_up">
      <Path
        transform="translate(30 66) scale(1.05)"
        d={SPARKLE_STAR_PATH}
        fill={theme.colors.confettiYellow}
      />
      <Path
        transform="translate(170 76) scale(0.95)"
        d={SPARKLE_STAR_PATH}
        fill={theme.colors.petSparkle}
      />
      <Path
        transform="translate(48 28) scale(0.7)"
        d={SPARKLE_STAR_PATH}
        fill={theme.colors.petSparkle}
      />
      <Path
        transform="translate(154 34) scale(0.8)"
        d={SPARKLE_STAR_PATH}
        fill={theme.colors.confettiYellow}
      />
    </G>
  );
}

function FaintedIllustration({ fillColor }: { fillColor: string }) {
  return (
    <G testID="pet-drop-face-fainted">
      <Ellipse cx="100" cy="186" rx="86" ry="8" fill={theme.colors.petShadow} />
      <Path
        d={PUDDLE_BODY_PATH}
        fill={fillColor}
        fillOpacity={0.72}
        stroke={theme.colors.petStroke}
        strokeWidth={4}
        testID="pet-drop-body"
      />
      <Path
        d="M71 148 l14 14 M85 148 l-14 14"
        stroke={theme.colors.petStroke}
        strokeWidth={4.5}
        strokeLinecap="round"
      />
      <Path
        d="M115 148 l14 14 M129 148 l-14 14"
        stroke={theme.colors.petStroke}
        strokeWidth={4.5}
        strokeLinecap="round"
      />
      <Path
        d="M92 172 q8 -4 16 0"
        stroke={theme.colors.petStroke}
        strokeWidth={4}
        fill="none"
        strokeLinecap="round"
      />
      <SleepZzz xSmall={150} ySmall={110} xLarge={166} yLarge={88} />
    </G>
  );
}

/**
 * Pure visual pet illustration driven by API state/color/events, respecting reduce-motion preferences.
 */
export const PetDrop = React.memo(function PetDrop({
  state,
  color,
  name,
  scene = 'default',
  accessory = 'none',
  event = null,
  size = theme.sizes.petDefaultSize,
  reduceMotion,
  style,
  testID = 'pet-drop',
}: PetDropProps) {
  const { t } = useTranslation();
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);
  const [bounceY] = useState(() => new Animated.Value(0));

  const isReduceMotion = reduceMotion ?? systemReduceMotion;
  const shouldAnimate = state === 'happy' && event !== 'calm' && !isReduceMotion;

  useEffect(() => {
    if (reduceMotion !== undefined) {
      return;
    }

    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (isMounted) {
          setSystemReduceMotion(enabled);
        }
      })
      .catch(() => {
        // Ignore environments without native AccessibilityInfo support
      });

    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      if (isMounted) {
        setSystemReduceMotion(enabled);
      }
    });

    return () => {
      isMounted = false;
      subscription?.remove?.();
    };
  }, [reduceMotion]);

  useEffect(() => {
    if (!shouldAnimate) {
      bounceY.setValue(0);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(bounceY, {
          toValue: -theme.spacing.xs,
          duration: BOUNCE_DURATION_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(bounceY, {
          toValue: 0,
          duration: BOUNCE_DURATION_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => {
      animation.stop();
      bounceY.setValue(0);
    };
  }, [bounceY, shouldAnimate]);

  const fillColor = theme.colors.petColors[color];
  const stateText = event ? t(`pet.event.${event}`) : t(`pet.state.${state}`);
  const accessibilityLabel = t('pet.accessibility.dropLabel', {
    name,
    state: stateText,
  });

  const renderSvgContent = () => {
    if (event === 'calm') {
      return (
        <G testID="pet-drop-event-calm">
          <Ellipse cx="100" cy="192" rx="52" ry="6" fill={theme.colors.petShadow} />
          <DropShell fillColor={fillColor}>
            <CalmFace />
          </DropShell>
        </G>
      );
    }

    if (event === 'celebrate' || event === 'wake_up') {
      return (
        <G>
          <Ellipse cx="100" cy="192" rx="52" ry="6" fill={theme.colors.petShadow} />
          <DropShell fillColor={fillColor}>
            <HappyFace />
          </DropShell>
          {event === 'celebrate' ? <CelebrateConfetti /> : <WakeUpSparkles />}
        </G>
      );
    }

    if (state === 'fainted') {
      return <FaintedIllustration fillColor={fillColor} />;
    }

    if (state === 'tired') {
      return (
        <G>
          <Ellipse cx="100" cy="192" rx="52" ry="6" fill={theme.colors.petShadow} />
          <G transform="translate(0 10) scale(1 0.94)">
            <DropShell fillColor={fillColor} fillOpacity={0.84}>
              <TiredFace />
            </DropShell>
          </G>
        </G>
      );
    }

    if (state === 'sleepy') {
      return (
        <G>
          <Ellipse cx="100" cy="192" rx="52" ry="6" fill={theme.colors.petShadow} />
          <G transform="translate(0 6) scale(1 0.97)">
            <DropShell fillColor={fillColor} fillOpacity={0.86}>
              <SleepyFace />
            </DropShell>
          </G>
          <SleepZzz xSmall={152} ySmall={98} xLarge={166} yLarge={76} />
        </G>
      );
    }

    if (state === 'paused') {
      return (
        <G testID="pet-drop-face-paused">
          <Ellipse cx="100" cy="192" rx="52" ry="6" fill={theme.colors.petShadow} />
          <DropShell fillColor={fillColor} fillOpacity={0.86}>
            <SleepyFace />
          </DropShell>
          <PausedNightcap />
          <SleepZzz xSmall={152} ySmall={96} xLarge={166} yLarge={74} />
        </G>
      );
    }

    return (
      <G>
        <Ellipse cx="100" cy="192" rx="52" ry="6" fill={theme.colors.petShadow} />
        <DropShell fillColor={fillColor}>
          <HappyFace />
        </DropShell>
        <HappySparkles />
      </G>
    );
  };

  const showAccessory = accessory !== 'none' && state !== 'fainted' && state !== 'paused';

  const svgElement = (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <SceneBackdrop scene={scene} />
      {renderSvgContent()}
      {showAccessory ? <AccessoryOverlay accessory={accessory} /> : null}
    </Svg>
  );

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.container, { width: size, height: size }, style]}
    >
      {shouldAnimate ? (
        <Animated.View
          testID={`pet-drop-state-${state}`}
          style={{ transform: [{ translateY: bounceY }] }}
        >
          {svgElement}
        </Animated.View>
      ) : (
        <View testID={`pet-drop-state-${state}`}>{svgElement}</View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
