import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Path,
  RadialGradient,
  Rect,
  Skia,
  vec,
} from "@shopify/react-native-skia";
import { hideAsync } from "expo-splash-screen";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, useColorScheme, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { KIROKU_THEMES, resolveColorMode } from "@/lib/themes";
import { useThemeStore } from "@/stores/theme-store";

// Lucide Feather icon paths (24x24 viewBox)
const FEATHER_BODY_PATH =
  "M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z";
const FEATHER_SPINE_PATH = "M16 8L2 22";
const FEATHER_BARB_PATH = "M17.5 15H9";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

const HSL_REGEX =
  /^hsla?\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%(?:\s*\/\s*([\d.]+))?\s*\)$/i;

function hslToRgb(
  hue: number,
  saturationPct: number,
  lightnessPct: number
): [number, number, number] {
  const h = ((hue % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, saturationPct)) / 100;
  const l = Math.max(0, Math.min(100, lightnessPct)) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (h < 60) {
    rPrime = c;
    gPrime = x;
  } else if (h < 120) {
    rPrime = x;
    gPrime = c;
  } else if (h < 180) {
    gPrime = c;
    bPrime = x;
  } else if (h < 240) {
    gPrime = x;
    bPrime = c;
  } else if (h < 300) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  return [
    Math.round((rPrime + m) * 255),
    Math.round((gPrime + m) * 255),
    Math.round((bPrime + m) * 255),
  ];
}

function toRgba(color: string, alphaOverride?: number): string {
  const match = color.trim().match(HSL_REGEX);
  if (!match) {
    return color;
  }
  const h = Number(match[1]);
  const s = Number(match[2]);
  const l = Number(match[3]);
  let alpha = 1;
  if (alphaOverride !== undefined) {
    alpha = alphaOverride;
  } else if (match[4] !== undefined) {
    alpha = Number(match[4]);
  }
  const [r, g, b] = hslToRgb(h, s, l);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function AnimatedSplashScreen({ isReady }: { isReady: boolean }) {
  const { width, height } = useWindowDimensions();
  const systemScheme = useColorScheme();
  const preferences = useThemeStore((state) => state.preferences);
  const [isVisible, setIsVisible] = useState(true);
  const [minDurationElapsed, setMinDurationElapsed] = useState(false);
  const hasStartedExitRef = useRef(false);

  const resolvedMode = resolveColorMode(preferences.mode, systemScheme);
  const isDark = resolvedMode === "dark";
  const themeDef =
    KIROKU_THEMES.find((item) => item.id === preferences.theme) ??
    KIROKU_THEMES[0];
  const swatch = isDark ? themeDef.dark : themeDef.light;

  const colors = useMemo(
    () => ({
      background: toRgba(swatch.background),
      surface: toRgba(swatch.surface),
      border: toRgba(swatch.border),
      accent: toRgba(swatch.accent),
      accentSoft: toRgba(swatch.accent, isDark ? 0.24 : 0.16),
      accentGlow: toRgba(swatch.accent, isDark ? 0.32 : 0.22),
      accentFill: toRgba(swatch.accent, isDark ? 0.18 : 0.12),
      accentTransparent: toRgba(swatch.accent, 0),
    }),
    [isDark, swatch]
  );

  const paths = useMemo(() => {
    const body = Skia.Path.MakeFromSVGString(FEATHER_BODY_PATH);
    const spine = Skia.Path.MakeFromSVGString(FEATHER_SPINE_PATH);
    const barb = Skia.Path.MakeFromSVGString(FEATHER_BARB_PATH);
    return { body, spine, barb };
  }, []);

  const reducedMotion = useReducedMotion();
  const spineProgress = useSharedValue(reducedMotion ? 1 : 0);
  const bodyProgress = useSharedValue(reducedMotion ? 1 : 0);
  const barbProgress = useSharedValue(reducedMotion ? 1 : 0);
  const fillOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const badgeScale = useSharedValue(reducedMotion ? 1 : 0.9);
  const containerOpacity = useSharedValue(1);
  const containerScale = useSharedValue(1);

  useEffect(() => {
    hideAsync().catch(() => undefined);

    if (reducedMotion) {
      setMinDurationElapsed(true);
      return;
    }

    badgeScale.set(
      withSpring(1, {
        duration: 350,
        dampingRatio: 0.9,
        reduceMotion: ReduceMotion.System,
      })
    );

    spineProgress.set(
      withTiming(1, {
        duration: 220,
        easing: EASE_OUT,
        reduceMotion: ReduceMotion.System,
      })
    );

    bodyProgress.set(
      withDelay(
        90,
        withTiming(1, {
          duration: 300,
          easing: EASE_IN_OUT,
          reduceMotion: ReduceMotion.System,
        })
      )
    );

    barbProgress.set(
      withDelay(
        240,
        withTiming(1, {
          duration: 180,
          easing: EASE_OUT,
          reduceMotion: ReduceMotion.System,
        })
      )
    );

    fillOpacity.set(
      withDelay(
        280,
        withTiming(1, {
          duration: 180,
          easing: EASE_OUT,
          reduceMotion: ReduceMotion.System,
        })
      )
    );

    const timer = setTimeout(() => {
      setMinDurationElapsed(true);
    }, 460);

    return () => clearTimeout(timer);
  }, [
    badgeScale,
    barbProgress,
    bodyProgress,
    fillOpacity,
    reducedMotion,
    spineProgress,
  ]);

  useEffect(() => {
    if (!(isReady && minDurationElapsed) || hasStartedExitRef.current) {
      return;
    }
    hasStartedExitRef.current = true;

    const fallbackTimer = setTimeout(() => {
      setIsVisible(false);
    }, 240);

    if (!reducedMotion) {
      containerScale.set(
        withTiming(1.04, {
          duration: 200,
          easing: EASE_OUT,
          reduceMotion: ReduceMotion.System,
        })
      );
    }
    containerOpacity.set(
      withTiming(
        0,
        {
          duration: 200,
          easing: EASE_OUT,
          reduceMotion: ReduceMotion.System,
        },
        (finished) => {
          if (finished) {
            scheduleOnRN(setIsVisible, false);
          }
        }
      )
    );

    return () => clearTimeout(fallbackTimer);
  }, [
    containerOpacity,
    containerScale,
    isReady,
    minDurationElapsed,
    reducedMotion,
  ]);

  const centerX = width / 2;
  const centerY = height / 2;
  const baseRadius = Math.min(width, height) * 0.42;

  const badgeTransform = useDerivedValue(() => [{ scale: badgeScale.get() }]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.get(),
    transform: [{ scale: containerScale.get() }],
  }));

  if (!isVisible) {
    return null;
  }

  const isTablet = width >= 768;
  const iconSize = isTablet ? 76 : 64;
  const iconScale = iconSize / 24;
  const badgeRadius = isTablet ? 72 : 60;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.background, zIndex: 999 },
        containerAnimatedStyle,
      ]}
    >
      <Canvas style={StyleSheet.absoluteFill}>
        <Rect
          color={colors.background}
          height={height}
          width={width}
          x={0}
          y={0}
        />

        {/* Static ambient background glow matching active theme */}
        <Circle cx={centerX} cy={centerY} r={baseRadius * 0.96}>
          <RadialGradient
            c={vec(centerX, centerY)}
            colors={[
              colors.accentGlow,
              colors.accentSoft,
              colors.accentTransparent,
            ]}
            r={baseRadius * 1.15}
          />
          <BlurMask blur={48} style="normal" />
        </Circle>

        <Circle
          color={colors.accentSoft}
          cx={centerX}
          cy={centerY - 45}
          r={baseRadius * 0.45}
        >
          <BlurMask blur={56} style="normal" />
        </Circle>

        {/* Subtle circular badge behind logo */}
        <Group origin={vec(centerX, centerY)} transform={badgeTransform}>
          <Circle
            color={colors.surface}
            cx={centerX}
            cy={centerY}
            r={badgeRadius}
          />
          <Circle
            color={colors.border}
            cx={centerX}
            cy={centerY}
            r={badgeRadius}
            strokeWidth={1.5}
            style="stroke"
          />

          {/* Lucide Feather SVG paths */}
          <Group
            transform={[
              { translateX: centerX - iconSize / 2 },
              { translateY: centerY - iconSize / 2 },
              { scale: iconScale },
            ]}
          >
            {paths.body ? (
              <Path
                color={colors.accentFill}
                opacity={fillOpacity}
                path={paths.body}
                style="fill"
              />
            ) : null}

            {paths.body ? (
              <Path
                color={colors.accent}
                end={bodyProgress}
                path={paths.body}
                start={0}
                strokeCap="round"
                strokeJoin="round"
                strokeWidth={2}
                style="stroke"
              />
            ) : null}

            {paths.spine ? (
              <Path
                color={colors.accent}
                end={spineProgress}
                path={paths.spine}
                start={0}
                strokeCap="round"
                strokeJoin="round"
                strokeWidth={2}
                style="stroke"
              />
            ) : null}

            {paths.barb ? (
              <Path
                color={colors.accent}
                end={barbProgress}
                path={paths.barb}
                start={0}
                strokeCap="round"
                strokeJoin="round"
                strokeWidth={2}
                style="stroke"
              />
            ) : null}
          </Group>
        </Group>
      </Canvas>
    </Animated.View>
  );
}
