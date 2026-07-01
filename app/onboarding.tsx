import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Dimensions, FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Assets } from "../constants/Assets";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";

const { width, height } = Dimensions.get("window");

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(0);

  const slides = [
    {
      key: "1",
      image: { uri: Assets.ONBOARDING.SLIDE_1 },
      title: t('onboarding.slide1.title'),
      description: t('onboarding.slide1.desc'),
    },
    {
      key: "2",
      image: { uri: Assets.ONBOARDING.SLIDE_2 },
      title: t('onboarding.slide2.title'),
      description: t('onboarding.slide2.desc'),
    },
    {
      key: "3",
      image: { uri: Assets.ONBOARDING.SLIDE_3 },
      title: t('onboarding.slide3.title'),
      description: t('onboarding.slide3.desc'),
    },
  ];
  const flatListRef = useRef<FlatList>(null);
  const router = useRouter();

  const completeOnboarding = async () => {
    await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    router.replace("/login");
  };

  const handleNext = () => {
    if (currentIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1 });
    } else {
      completeOnboarding();
    }
  };

  const handleSkip = () => {
    completeOnboarding();
  };

  const onViewRef = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index);
    }
  });

  const viewConfigRef = useRef({ viewAreaCoveragePercentThreshold: 50 });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        ref={flatListRef}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => (
          <View style={styles.slide}>
            <View style={[styles.imageContainer, { backgroundColor: colors.background }]}>
              <Image source={item.image} style={styles.image} resizeMode="contain" />
            </View>
            <View style={[styles.textContainer, { backgroundColor: colors.onboardingAction, paddingBottom: 24 + insets.bottom }]}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.description}>{item.description}</Text>
            </View>
          </View>
        )}
        onViewableItemsChanged={onViewRef.current}
        viewabilityConfig={viewConfigRef.current}
      />

      <View style={[styles.bottomControls, { bottom: insets.bottom > 0 ? insets.bottom + 16 : 40 }]}>
        <TouchableOpacity
          onPress={handleSkip}
          disabled={currentIndex === slides.length - 1}
          style={currentIndex === slides.length - 1 && styles.hiddenSkip}
        >
          <Text style={styles.skipText}>{t('actions.skip')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.nextButton} onPress={handleNext} activeOpacity={0.85}>
          <Text style={styles.nextButtonText}>
            {currentIndex === slides.length - 1 ? t('actions.start') : t('actions.next')}
          </Text>
          <Feather name={currentIndex === slides.length - 1 ? "check" : "arrow-right"} size={20} color="#333" />
        </TouchableOpacity>
      </View>

      <View style={styles.pagination}>
        {slides.map((_, index) => (
          <View
            key={index}
            style={[styles.dot, { backgroundColor: currentIndex === index ? "#fff" : "rgba(255,255,255,0.5)", width: currentIndex === index ? 16 : 8 }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  slide: { width, height },
  imageContainer: { flex: 0.6, justifyContent: "center", alignItems: "center" },
  image: { width: width * 0.7, height: height * 0.5 },
  textContainer: { flex: 0.4, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 24, justifyContent: "center" },
  title: { color: "#fff", fontSize: 22, fontWeight: "700", marginBottom: 12 },
  description: { color: "#fff", fontSize: 16, lineHeight: 24 },
  bottomControls: { position: "absolute", bottom: 40, width: width, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 24, alignItems: "center" },
  skipText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  hiddenSkip: { opacity: 0 },
  nextButton: { minWidth: 112, height: 56, borderRadius: 28, backgroundColor: "#fff", justifyContent: "center", alignItems: "center", flexDirection: "row", gap: 8, paddingHorizontal: 18 },
  nextButtonText: { color: "#333", fontSize: 16, fontWeight: "800" },
  pagination: { position: "absolute", bottom: height * 0.4 + 20, alignSelf: "center", flexDirection: "row" },
  dot: { height: 8, width: 8, borderRadius: 4, marginHorizontal: 4 },
});
