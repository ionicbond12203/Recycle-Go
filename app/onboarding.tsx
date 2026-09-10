import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  FlatListProps,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewToken,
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
import { Assets } from "../constants/Assets";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";

/**
 * Design rules for this screen, kept deliberately narrow so it stays consistent:
 * - One accent: colors.onboardingAction. Everything sitting on the panel is white
 *   or a white alpha, so no second hue is introduced.
 * - Radius scale: panel 32, CTA is a pill, dots 4. Nothing else is rounded.
 * - Spacing rhythm: multiples of 4, laid out with gap rather than stacked margins.
 * - Motion: parallax and fade tied to the scroll offset (spatial continuity) plus a
 *   120ms press response. Nothing else moves, and Reduce Motion drops it to a fade.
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

const ON_PANEL = "#FFFFFF";
const ON_PANEL_MUTED = "rgba(255, 255, 255, 0.82)";
const ON_PANEL_DIM = "rgba(255, 255, 255, 0.45)";
const MEDIA_DISC = "rgba(46, 124, 130, 0.10)";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const PRESS_IN = { duration: 120, easing: EASE_OUT } as const;
const PRESS_OUT = { duration: 160, easing: EASE_OUT } as const;

type Slide = {
  key: string;
  uri: string;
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

function Dot({ index, scrollX, width }: { index: number; scrollX: SharedValue<number>; width: number }) {
  const animatedStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.value, input, [DOT_SIZE, DOT_ACTIVE_WIDTH, DOT_SIZE], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, input, [0.4, 1, 0.4], Extrapolation.CLAMP),
    };
  });

  return <Animated.View style={[styles.dot, animatedStyle]} />;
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
  reduceMotion,
  failed,
  onFailed,
}: {
  item: Slide;
  index: number;
  scrollX: SharedValue<number>;
  width: number;
  height: number;
  panelHeight: number;
  topInset: number;
  bottomPadding: number;
  reduceMotion: boolean;
  failed: boolean;
  onFailed: (key: string) => void;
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
        <View style={styles.mediaDisc} pointerEvents="none" />
        <Animated.View style={[styles.mediaInner, mediaStyle]}>
          {failed ? (
            // Designed failure state: the remote illustration is decorative, so the
            // slide degrades to a quiet placeholder instead of an empty gap.
            <View style={styles.mediaFallback}>
              <Feather name="image" size={40} color={ON_PANEL_DIM} />
            </View>
          ) : (
            <Image
              source={{ uri: item.uri }}
              style={styles.image}
              contentFit="contain"
              transition={260}
              cachePolicy="memory-disk"
              accessible={false}
              onError={() => onFailed(item.key)}
            />
          )}
        </Animated.View>
      </View>

      <Animated.View style={[styles.copy, copyStyle, { height: panelHeight, paddingBottom: bottomPadding }]}>
        <Text
          style={styles.title}
          numberOfLines={TITLE_LINES}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityRole="header"
        >
          {item.title}
        </Text>
        <Text style={styles.description} numberOfLines={DESC_LINES} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {item.description}
        </Text>
      </Animated.View>
    </View>
  );
}

export default function OnboardingScreen() {
  const { colors, isDark } = useTheme();
  const { t, language } = useLanguage();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width, height, fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const slides = useMemo<Slide[]>(
    () => [
      {
        key: "1",
        uri: Assets.ONBOARDING.SLIDE_1,
        title: t("onboarding.slide1.title"),
        description: t("onboarding.slide1.desc"),
      },
      {
        key: "2",
        uri: Assets.ONBOARDING.SLIDE_2,
        title: t("onboarding.slide2.title"),
        description: t("onboarding.slide2.desc"),
      },
      {
        key: "3",
        uri: Assets.ONBOARDING.SLIDE_3,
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
    height * 0.62,
    copyTopPadding +
    TITLE_LINE_HEIGHT * TITLE_LINES * cappedScale +
    12 +
    DESC_LINE_HEIGHT * DESC_LINES * cappedScale +
    copyBottomPadding,
  );

  // Warm the remaining illustrations so paging never lands on an empty frame.
  useEffect(() => {
    Image.prefetch(
      slides.map((slide) => slide.uri),
      "memory-disk",
    ).catch(() => { });
  }, [slides]);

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

  const markFailed = useCallback((key: string) => {
    setFailedImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const onViewRef = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const next = viewableItems[0]?.index;
    if (next == null || next === lastIndexRef.current) return;
    lastIndexRef.current = next;
    setCurrentIndex(next);
    tap(() => Haptics.selectionAsync());
  });

  const viewConfigRef = useRef({ viewAreaCoveragePercentThreshold: 50 });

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
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? "light" : "dark"} />

      {/* The panel is a fixed layer and the slides scroll transparently over it, so
          the surface never re-draws or seams during a page change. */}
      <View
        style={[styles.panel, { height: panelHeight, backgroundColor: colors.onboardingAction }]}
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
            reduceMotion={reduceMotion}
            failed={!!failedImages[item.key]}
            onFailed={markFailed}
          />
        )}
        onViewableItemsChanged={onViewRef.current}
        viewabilityConfig={viewConfigRef.current}
      />

      <View
        style={[styles.pagination, { bottom: panelHeight - DOT_INSET - DOT_SIZE }]}
        pointerEvents="none"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`${currentIndex + 1} / ${slides.length}`}
      >
        {slides.map((slide, index) => (
          <Dot key={slide.key} index={index} scrollX={scrollX} width={width} />
        ))}
      </View>

      <View style={[styles.bottomControls, { paddingBottom: safeBottom }]}>
        <Animated.View style={skipStyle} pointerEvents={isLast ? "none" : "auto"}>
          <Pressable
            onPress={handleSkip}
            disabled={isLast}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t("actions.skip")}
            accessibilityElementsHidden={isLast}
            style={({ pressed }) => [styles.skipButton, pressed && styles.skipPressed]}
          >
            <Text style={styles.skipText} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {t("actions.skip")}
            </Text>
          </Pressable>
        </Animated.View>

        <Animated.View style={ctaStyle}>
          <Pressable
            onPress={handleNext}
            onPressIn={() => {
              pressScale.value = withTiming(0.97, PRESS_IN);
            }}
            onPressOut={() => {
              pressScale.value = withTiming(1, PRESS_OUT);
            }}
            accessibilityRole="button"
            accessibilityLabel={isLast ? t("actions.start") : t("actions.next")}
            style={styles.nextButton}
          >
            <Text
              style={[styles.nextButtonText, { color: colors.onboardingAction }]}
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              {isLast ? t("actions.start") : t("actions.next")}
            </Text>
            <Feather name={isLast ? "check" : "arrow-right"} size={20} color={colors.onboardingAction} />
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
    // Keeps the decorative disc from bleeding onto the panel on short/landscape windows.
    overflow: "hidden",
    paddingHorizontal: 32,
    paddingBottom: DOT_INSET,
  },
  mediaDisc: {
    position: "absolute",
    alignSelf: "center",
    top: "18%",
    width: "82%",
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: MEDIA_DISC,
  },
  mediaInner: { flex: 1, width: "100%", alignItems: "center", justifyContent: "center" },
  image: { flex: 1, width: "100%" },
  mediaFallback: { flex: 1, width: "100%", alignItems: "center", justifyContent: "center" },
  copy: {
    paddingHorizontal: COPY_GUTTER,
    paddingTop: DOT_INSET + DOT_SIZE + COPY_GUTTER,
    gap: 12,
  },
  title: {
    color: ON_PANEL,
    fontSize: 28,
    lineHeight: TITLE_LINE_HEIGHT,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  description: {
    color: ON_PANEL_MUTED,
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
    backgroundColor: ON_PANEL,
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
    color: ON_PANEL_MUTED,
    fontSize: 16,
    fontWeight: "600",
  },
  nextButton: {
    minWidth: 128,
    height: CONTROL_HEIGHT,
    borderRadius: CONTROL_HEIGHT / 2,
    borderCurve: "continuous",
    backgroundColor: ON_PANEL,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: SPACING,
    paddingHorizontal: 22,
    boxShadow: "0px 6px 16px rgba(0, 0, 0, 0.18)",
  },
  nextButtonText: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
});
