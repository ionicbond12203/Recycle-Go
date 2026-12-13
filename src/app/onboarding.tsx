import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  FlatList,
  FlatListProps,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  type AnimatedProps,
  Easing,
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Assets, OnboardingColors, type OnboardingPalette } from "../constants/Assets";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";

/**
 * Design rules for this screen, kept deliberately narrow so it stays consistent:
 * - One accent: the forest green in OnboardingColors. Everything sitting on the
 *   panel is white or a white alpha, so no second hue is introduced.
 * - Radius scale: panel 32, CTA is a pill, dots 4. Nothing else is rounded.
 * - Spacing rhythm: multiples of 4, laid out with gap rather than stacked margins.
 * - Motion: parallax and fade tied to the scroll offset (spatial continuity) plus a
 *   120ms press response. Nothing else moves, and Reduce Motion drops it to a fade.
 *
 * The art follows one drawing language rather than one composition. Shared: a
 * single stroke weight derived from the glyph size (Feather draws a 2px stroke in
 * a 24px box, so stroke = glyph / 12 keeps hand-drawn edges and glyph edges the
 * same weight), the accent plus two tints of it, solid mass for the subject and
 * outline for context, and every object standing on one common ground line. Not
 * shared: the composition. Scan is a centred frame, pickup is a left-to-right
 * street scene, growth is a vertical column, so the three read as three pictures
 * of the same product rather than one template with the icons swapped.
 */
const SPACING = 8;
const PANEL_RADIUS = 32;
const DOT_SIZE = 8;
const DOT_ACTIVE_WIDTH = 24;
const DOT_INSET = 24;
const CONTROL_HEIGHT = 56;
const COPY_GUTTER = 28;
const MAX_FONT_SCALE = 1.35;

const TITLE_LINE_HEIGHT = 34;
const DESC_LINE_HEIGHT = 24;
const TITLE_LINES = 2;
const DESC_LINES = 4;

/** Scene stages are wider than they are tall; the art fills the box it is given. */
const STAGE_RATIO = 0.66;

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const PRESS_IN = { duration: 120, easing: EASE_OUT } as const;
const PRESS_OUT = { duration: 160, easing: EASE_OUT } as const;

type SceneId = (typeof Assets.ONBOARDING)[keyof typeof Assets.ONBOARDING];

type Slide = {
  key: string;
  scene: SceneId;
  title: string;
  description: string;
};

const AnimatedFlatList = Animated.FlatList as unknown as React.ForwardRefExoticComponent<
  AnimatedProps<FlatListProps<Slide>> & React.RefAttributes<FlatList<Slide>>
>;

/** Haptics are punctuation here: never the only feedback, and never fatal. */
const tap = (run: () => Promise<unknown>) => {
  run().catch(() => { });
};

/** Derives the art's tints from the theme token, so the palette can never drift. */
function withAlpha(hex: string, alpha: number) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const value = parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

type SceneMetrics = {
  /** Every Feather glyph in the art renders at this size. */
  glyph: number;
  /** Primary stroke, matched to the glyph's own 2-in-24 stroke ratio. */
  stroke: number;
  /** Secondary stroke for the smaller objects in a scene. */
  hair: number;
  /** Y of the ground line's top edge, measured from the stage bottom. */
  base: number;
  groundY: number;
  groundHeight: number;
};

type ScenePalette = {
  accent: string;
  soft: string;
  mid: string;
  faint: string;
  surface: string;
};

type SceneProps = ScenePalette & { size: number; m: SceneMetrics };

/**
 * Scan: a bottle held inside a scanner viewfinder, coins standing beside it.
 * Reads as "point the camera at a recyclable, get paid" without the caption.
 */
function ScanScene({ size, m, accent, soft, surface }: SceneProps) {
  const frameWidth = size * 0.4;
  const frameHeight = size * 0.5;
  const corner = size * 0.085;
  const cornerRadius = size * 0.03;

  return (
    <>
      <View style={{ position: "absolute", left: size * 0.3, bottom: m.base, alignItems: "center" }}>
        <View
          style={{
            width: size * 0.075,
            height: size * 0.028,
            borderRadius: size * 0.012,
            backgroundColor: accent,
          }}
        />
        <View
          style={{
            width: size * 0.06,
            height: size * 0.055,
            borderLeftWidth: m.hair,
            borderRightWidth: m.hair,
            borderColor: accent,
            backgroundColor: surface,
          }}
        />
        <View
          style={{
            width: size * 0.17,
            height: size * 0.28,
            borderRadius: size * 0.05,
            borderWidth: m.stroke,
            borderColor: accent,
            backgroundColor: soft,
            marginTop: -m.hair,
          }}
        />
      </View>

      <View
        style={{
          position: "absolute",
          left: size * 0.185,
          bottom: m.base - size * 0.055,
          width: frameWidth,
          height: frameHeight,
        }}
      >
        <View
          style={[
            styles.sceneCorner,
            {
              top: 0,
              left: 0,
              width: corner,
              height: corner,
              borderColor: accent,
              borderTopWidth: m.stroke,
              borderLeftWidth: m.stroke,
              borderTopLeftRadius: cornerRadius,
            },
          ]}
        />
        <View
          style={[
            styles.sceneCorner,
            {
              top: 0,
              right: 0,
              width: corner,
              height: corner,
              borderColor: accent,
              borderTopWidth: m.stroke,
              borderRightWidth: m.stroke,
              borderTopRightRadius: cornerRadius,
            },
          ]}
        />
        <View
          style={[
            styles.sceneCorner,
            {
              bottom: 0,
              left: 0,
              width: corner,
              height: corner,
              borderColor: accent,
              borderBottomWidth: m.stroke,
              borderLeftWidth: m.stroke,
              borderBottomLeftRadius: cornerRadius,
            },
          ]}
        />
        <View
          style={[
            styles.sceneCorner,
            {
              bottom: 0,
              right: 0,
              width: corner,
              height: corner,
              borderColor: accent,
              borderBottomWidth: m.stroke,
              borderRightWidth: m.stroke,
              borderBottomRightRadius: cornerRadius,
            },
          ]}
        />
        <View
          style={{
            position: "absolute",
            left: size * 0.03,
            right: size * 0.03,
            top: frameHeight * 0.46,
            height: m.stroke,
            borderRadius: m.stroke / 2,
            backgroundColor: accent,
          }}
        />
      </View>

      <View
        style={{
          position: "absolute",
          left: size * 0.755,
          bottom: m.base,
          width: size * 0.14,
          height: size * 0.14,
          borderRadius: size * 0.07,
          borderWidth: m.hair,
          borderColor: accent,
          backgroundColor: surface,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: size * 0.62,
          bottom: m.base,
          width: size * 0.19,
          height: size * 0.19,
          borderRadius: size * 0.095,
          borderWidth: m.stroke,
          borderColor: accent,
          backgroundColor: soft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          allowFontScaling={false}
          style={{
            color: accent,
            fontSize: size * 0.072,
            fontWeight: "800",
            letterSpacing: -size * 0.001,
          }}
        >
          RM
        </Text>
      </View>
    </>
  );
}

/**
 * Pickup: a bin waiting at a door on the left, a collection truck arriving from
 * the right. The empty middle is the point — the distance is what gets covered
 * for you.
 */
function PickupScene({ size, m, accent, soft, mid, surface }: SceneProps) {
  return (
    <>
      <View
        style={{
          position: "absolute",
          left: size * 0.05,
          bottom: m.base,
          width: size * 0.22,
          height: size * 0.4,
          borderWidth: m.stroke,
          borderColor: accent,
          borderTopLeftRadius: size * 0.11,
          borderTopRightRadius: size * 0.11,
          backgroundColor: surface,
        }}
      >
        <View
          style={{
            position: "absolute",
            right: size * 0.03,
            bottom: size * 0.17,
            width: size * 0.032,
            height: size * 0.032,
            borderRadius: size * 0.016,
            backgroundColor: accent,
          }}
        />
      </View>

      <View
        style={{
          position: "absolute",
          left: size * 0.33,
          bottom: m.base,
          width: size * 0.19,
          height: size * 0.22,
          borderWidth: m.hair,
          borderColor: accent,
          borderRadius: size * 0.025,
          backgroundColor: soft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Feather name="refresh-cw" size={m.glyph * 0.44} color={accent} />
      </View>
      <View
        style={{
          position: "absolute",
          left: size * 0.31,
          bottom: m.base + size * 0.22 - m.hair,
          width: size * 0.23,
          height: m.hair * 1.8,
          borderRadius: m.hair,
          backgroundColor: accent,
        }}
      />

      <View
        style={{
          position: "absolute",
          right: size * 0.32,
          bottom: m.base + size * 0.17,
          width: size * 0.1,
          height: m.hair * 0.9,
          borderRadius: m.hair,
          backgroundColor: mid,
        }}
      />
      <View
        style={{
          position: "absolute",
          right: size * 0.34,
          bottom: m.base + size * 0.1,
          width: size * 0.07,
          height: m.hair * 0.9,
          borderRadius: m.hair,
          backgroundColor: mid,
        }}
      />

      <View style={{ position: "absolute", right: size * 0.03, bottom: m.base - m.glyph * 0.1 }}>
        <Feather name="truck" size={m.glyph} color={accent} />
      </View>
    </>
  );
}

/**
 * Impact: three columns rising left to right - outline, then tint, then solid -
 * with a leaf breaking out of the newest one and the metric they measure labelled
 * above them. The progression is the point: what has been saved so far, and that
 * it climbs. Same drawing language as the other two, different shape of picture.
 */
function ImpactScene({ size, m, accent, soft, surface }: SceneProps) {
  const barWidth = size * 0.14;
  const gap = size * 0.05;
  const first = (size - (barWidth * 3 + gap * 2)) / 2;
  const cap = barWidth / 2;
  const leaf = size * 0.12;
  const heights = [size * 0.15, size * 0.24, size * 0.34];

  const column = (index: number) => ({
    position: "absolute" as const,
    left: first + index * (barWidth + gap),
    bottom: m.base,
    width: barWidth,
    height: heights[index],
    borderTopLeftRadius: cap,
    borderTopRightRadius: cap,
  });

  return (
    <>
      <View style={[column(0), { borderWidth: m.stroke, borderColor: accent, backgroundColor: surface }]} />
      <View style={[column(1), { borderWidth: m.stroke, borderColor: accent, backgroundColor: soft }]} />
      <View style={[column(2), { backgroundColor: accent }]} />

      {/* Breaking out of the newest column, so the growth reads as the result. */}
      <View
        style={{
          position: "absolute",
          left: first + 2 * (barWidth + gap) + barWidth * 0.42,
          bottom: m.base + heights[2] - size * 0.015,
          width: leaf,
          height: leaf,
          borderTopLeftRadius: leaf,
          borderBottomRightRadius: leaf,
          backgroundColor: accent,
          transform: [{ rotate: "-8deg" }],
        }}
      />

      <Text
        allowFontScaling={false}
        style={{
          position: "absolute",
          left: first,
          bottom: m.base + size * 0.375,
          color: accent,
          fontSize: size * 0.055,
          fontWeight: "800",
          letterSpacing: size * 0.002,
        }}
      >
        CO<Text style={{ fontSize: size * 0.038, fontWeight: "800" }}>2</Text>
      </Text>
    </>
  );
}

const SCENES: Record<SceneId, (props: SceneProps) => React.ReactElement> = {
  scan: ScanScene,
  pickup: PickupScene,
  impact: ImpactScene,
};

/**
 * The slide illustration: drawn from primitives rather than shipped as artwork,
 * so it is crisp at any size, carries no background plate of its own, costs no
 * network request, and re-tints itself for light and dark.
 */
function SlideArt({ scene, size, theme, isDark }: {
  scene: SceneId;
  size: number;
  theme: OnboardingPalette;
  isDark: boolean;
}) {
  const glyph = size * 0.26;
  const stroke = Math.max(2, glyph / 12);
  const groundHeight = Math.max(2, stroke * 0.5);
  const groundY = size * 0.1;

  const m: SceneMetrics = {
    glyph,
    stroke,
    hair: Math.max(1.5, stroke * 0.62),
    groundY,
    groundHeight,
    base: groundY + groundHeight,
  };

  const palette: ScenePalette = {
    accent: theme.accent,
    surface: theme.background,
    soft: theme.soft,
    mid: withAlpha(theme.accent, isDark ? 0.5 : 0.38),
    faint: withAlpha(theme.accent, isDark ? 0.34 : 0.22),
  };

  const Scene = SCENES[scene];

  return (
    <View
      style={{ width: size, height: size * STAGE_RATIO }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={{
          position: "absolute",
          left: size * 0.05,
          bottom: groundY,
          width: size * 0.9,
          height: groundHeight,
          borderRadius: groundHeight / 2,
          backgroundColor: palette.faint,
        }}
      />
      <Scene size={size} m={m} {...palette} />
    </View>
  );
}

function Dot({ index, scrollX, width, color }: { index: number; scrollX: SharedValue<number>; width: number; color: string }) {
  const animatedStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.value, input, [DOT_SIZE, DOT_ACTIVE_WIDTH, DOT_SIZE], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, input, [0.4, 1, 0.4], Extrapolation.CLAMP),
    };
  });

  return <Animated.View style={[styles.dot, { backgroundColor: color }, animatedStyle]} />;
}

function OnboardingSlide({
  item,
  index,
  scrollX,
  width,
  height,
  panelHeight,
  topInset,
  bottomPadding,
  artSize,
  theme,
  isDark,
  reduceMotion,
}: {
  item: Slide;
  index: number;
  scrollX: SharedValue<number>;
  width: number;
  height: number;
  panelHeight: number;
  topInset: number;
  bottomPadding: number;
  artSize: number;
  theme: OnboardingPalette;
  isDark: boolean;
  reduceMotion: boolean;
}) {
  const input = [(index - 1) * width, index * width, (index + 1) * width];

  // The illustration trails the page it belongs to, which reads as depth rather
  // than as a flat filmstrip. Under Reduce Motion it becomes a plain cross-fade.
  const mediaStyle = useAnimatedStyle(() => {
    const opacity = interpolate(scrollX.value, input, [0, 1, 0], Extrapolation.CLAMP);
    if (reduceMotion) {
      return { opacity, transform: [{ translateX: 0 }, { scale: 1 }] };
    }
    return {
      opacity,
      transform: [
        { translateX: interpolate(scrollX.value, input, [-width * 0.22, 0, width * 0.22], Extrapolation.CLAMP) },
        { scale: interpolate(scrollX.value, input, [0.88, 1, 0.88], Extrapolation.CLAMP) },
      ],
    };
  });

  const copyStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      scrollX.value,
      [(index - 0.6) * width, index * width, (index + 0.6) * width],
      [0, 1, 0],
      Extrapolation.CLAMP,
    );
    if (reduceMotion) {
      return { opacity, transform: [{ translateY: 0 }] };
    }
    return {
      opacity,
      transform: [{ translateY: interpolate(scrollX.value, input, [14, 0, 14], Extrapolation.CLAMP) }],
    };
  });

  return (
    <View style={[styles.slide, { width, height }]}>
      <View style={[styles.media, { paddingTop: topInset + SPACING }]}>
        <Animated.View style={[styles.mediaInner, mediaStyle]}>
          <SlideArt scene={item.scene} size={artSize} theme={theme} isDark={isDark} />
        </Animated.View>
      </View>

      <Animated.View style={[styles.copy, copyStyle, { height: panelHeight, paddingBottom: bottomPadding }]}>
        <Text
          style={[styles.title, { color: theme.onPanel }]}
          numberOfLines={TITLE_LINES}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityRole="header"
        >
          {item.title}
        </Text>
        <Text
          style={[styles.description, { color: theme.onPanelMuted }]}
          numberOfLines={DESC_LINES}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {item.description}
        </Text>
      </Animated.View>
    </View>
  );
}

export default function OnboardingScreen() {
  const { isDark } = useTheme();
  // Light/dark still resolves from ThemeContext; only the token table is local.
  const theme = isDark ? OnboardingColors.dark : OnboardingColors.light;
  const { t, language } = useLanguage();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width, height, fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const [currentIndex, setCurrentIndex] = useState(0);

  const slides = useMemo<Slide[]>(
    () => [
      {
        key: "1",
        scene: Assets.ONBOARDING.SLIDE_1,
        title: t("onboarding.slide1.title"),
        description: t("onboarding.slide1.desc"),
      },
      {
        key: "2",
        scene: Assets.ONBOARDING.SLIDE_2,
        title: t("onboarding.slide2.title"),
        description: t("onboarding.slide2.desc"),
      },
      {
        key: "3",
        scene: Assets.ONBOARDING.SLIDE_3,
        title: t("onboarding.slide3.title"),
        description: t("onboarding.slide3.desc"),
      },
    ],
    // t is re-created on every render but only ever depends on the active language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language],
  );

  const flatListRef = useRef<FlatList<Slide>>(null);
  const scrollX = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const completedRef = useRef(false);
  const lastIndexRef = useRef(0);

  const isLast = currentIndex === slides.length - 1;
  const safeBottom = Math.max(insets.bottom, DOT_INSET);

  // Panel height is derived from the copy it has to hold (capped font scale
  // included) rather than from a magic fraction of the screen, so the controls can
  // never sit on top of the description and Dynamic Type does not clip it.
  const cappedScale = Math.min(fontScale, MAX_FONT_SCALE);
  const copyTopPadding = DOT_INSET + DOT_SIZE + COPY_GUTTER;
  const copyBottomPadding = COPY_GUTTER + CONTROL_HEIGHT + safeBottom;
  const panelHeight = Math.min(
    height * 0.72,
    copyTopPadding +
    TITLE_LINE_HEIGHT * TITLE_LINES * cappedScale +
    12 +
    DESC_LINE_HEIGHT * DESC_LINES * cappedScale +
    copyBottomPadding,
  );

  // Art width is set by whichever axis runs out first — the stage is STAGE_RATIO
  // as tall as it is wide — so it never crowds the panel on a short device nor
  // floats undersized on a tall one. The 380 ceiling stops it filling a tablet.
  const artSize = Math.max(
    140,
    Math.min(
      380,
      width - 72,
      (height - panelHeight - insets.top - DOT_INSET * 2) / STAGE_RATIO,
    ),
  );

  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollX.value = event.contentOffset.x;
  });

  const completeOnboarding = useCallback(async () => {
    if (completedRef.current) return;
    completedRef.current = true;
    try {
      await AsyncStorage.setItem("hasSeenOnboarding", "true");
    } catch (error) {
      // A failed write must not strand the user here; app/index.tsx will simply
      // show onboarding again on the next cold start.
      console.error("Failed to persist onboarding state:", error);
    }
    tap(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    router.replace("/login");
  }, [router]);

  const handleNext = useCallback(() => {
    if (currentIndex < slides.length - 1) {
      tap(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1, animated: true });
    } else {
      completeOnboarding();
    }
  }, [currentIndex, slides.length, completeOnboarding]);

  const handleSkip = useCallback(() => {
    completeOnboarding();
  }, [completeOnboarding]);

  const onViewableItemsChanged = useCallback<NonNullable<FlatListProps<Slide>["onViewableItemsChanged"]>>(({ viewableItems }) => {
    const next = viewableItems[0]?.index;
    if (next == null || next === lastIndexRef.current) return;
    lastIndexRef.current = next;
    setCurrentIndex(next);
    tap(() => Haptics.selectionAsync());
  }, []);

  const viewConfig = useMemo(() => ({ viewAreaCoveragePercentThreshold: 50 }), []);

  const getItemLayout = useCallback(
    (_: ArrayLike<Slide> | null | undefined, index: number) => ({
      length: width,
      offset: width * index,
      index,
    }),
    [width],
  );

  const skipStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      scrollX.value,
      [(slides.length - 2) * width, (slides.length - 1) * width],
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));

  const ctaStyle = useAnimatedStyle(() => ({ transform: [{ scale: pressScale.value }] }));

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? "light" : "dark"} />

      {/* The panel is a fixed layer and the slides scroll transparently over it, so
          the surface never re-draws or seams during a page change. */}
      <View
        style={[styles.panel, { height: panelHeight, backgroundColor: theme.panel }]}
        pointerEvents="none"
      />

      <AnimatedFlatList
        ref={flatListRef}
        data={slides}
        horizontal
        pagingEnabled
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item: Slide) => item.key}
        getItemLayout={getItemLayout}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        initialNumToRender={1}
        windowSize={3}
        renderItem={({ item, index }: { item: Slide; index: number }) => (
          <OnboardingSlide
            item={item}
            index={index}
            scrollX={scrollX}
            width={width}
            height={height}
            panelHeight={panelHeight}
            topInset={insets.top}
            bottomPadding={copyBottomPadding}
            artSize={artSize}
            theme={theme}
            isDark={isDark}
            reduceMotion={reduceMotion}
          />
        )}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewConfig}
      />

      <View
        style={[styles.pagination, { bottom: panelHeight - DOT_INSET - DOT_SIZE }]}
        pointerEvents="none"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${currentIndex + 1} / ${slides.length}`}
      >
        {slides.map((slide, index) => (
          <Dot key={slide.key} index={index} scrollX={scrollX} width={width} color={theme.onPanel} />
        ))}
      </View>

      <View style={[styles.bottomControls, { paddingBottom: safeBottom }]}>
        <Animated.View
          style={skipStyle}
          pointerEvents={isLast ? "none" : "auto"}
          importantForAccessibility={isLast ? "no-hide-descendants" : "auto"}
        >
          <Pressable
            onPress={handleSkip}
            disabled={isLast}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t("actions.skip")}
            accessibilityElementsHidden={isLast}
            style={({ pressed }) => [styles.skipButton, pressed && styles.skipPressed]}
          >
            <Text style={[styles.skipText, { color: theme.onPanelMuted }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {t("actions.skip")}
            </Text>
          </Pressable>
        </Animated.View>

        <Animated.View style={ctaStyle}>
          <Pressable
            onPress={handleNext}
            onPressIn={() => {
              pressScale.set(withTiming(0.97, PRESS_IN));
            }}
            onPressOut={() => {
              pressScale.set(withTiming(1, PRESS_OUT));
            }}
            accessibilityRole="button"
            accessibilityLabel={isLast ? t("actions.start") : t("actions.next")}
            style={[styles.nextButton, { backgroundColor: theme.cta }]}
          >
            <Text
              style={[styles.nextButtonText, { color: theme.onCta }]}
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              {isLast ? t("actions.start") : t("actions.next")}
            </Text>
            <Feather name={isLast ? "check" : "arrow-right"} size={20} color={theme.onCta} />
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: PANEL_RADIUS,
    borderTopRightRadius: PANEL_RADIUS,
    borderCurve: "continuous",
  },
  // Sized explicitly: a flex-based item in a horizontal list would collapse its width.
  slide: { flexDirection: "column" },
  media: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    // Keeps the art from bleeding onto the panel on short or landscape windows.
    overflow: "hidden",
    paddingHorizontal: 32,
    paddingBottom: DOT_INSET,
  },
  mediaInner: { flex: 1, width: "100%", alignItems: "center", justifyContent: "center" },
  sceneCorner: { position: "absolute", backgroundColor: "transparent" },
  copy: {
    paddingHorizontal: COPY_GUTTER,
    paddingTop: DOT_INSET + DOT_SIZE + COPY_GUTTER,
    gap: 12,
  },
  title: {
    fontSize: 28,
    lineHeight: TITLE_LINE_HEIGHT,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  description: {
    fontSize: 16,
    lineHeight: DESC_LINE_HEIGHT,
  },
  pagination: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: SPACING,
  },
  dot: {
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
  },
  bottomControls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: COPY_GUTTER,
  },
  skipButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  skipPressed: { opacity: 0.6 },
  skipText: {
    fontSize: 16,
    fontWeight: "600",
  },
  nextButton: {
    minWidth: 128,
    height: CONTROL_HEIGHT,
    borderRadius: CONTROL_HEIGHT / 2,
    borderCurve: "continuous",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: SPACING,
    paddingHorizontal: 22,
    boxShadow: "0px 6px 16px rgba(20, 38, 27, 0.28)",
  },
  nextButtonText: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
});
