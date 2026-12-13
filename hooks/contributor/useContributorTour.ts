import AsyncStorage from "@react-native-async-storage/async-storage";
import { type ComponentRef, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { View } from "react-native";

import type { CoachMarkStep } from "../../components/onboarding/CoachMarkOverlay";

const CONTRIBUTOR_TOUR_STORAGE_KEY = "hasSeenContributorTour:v3";

type TourTarget = ComponentRef<typeof View>;
export type TourTargetRef = RefObject<TourTarget | null>;

export type ContributorScreen = "home" | "result" | "cart" | "tracking" | "profile";

type Translate = (key: string) => string;

interface UseContributorTourOptions {
  currentScreen: ContributorScreen;
  isEcoBotOpen: boolean;
  isGuest: boolean;
  isManualModalOpen: boolean;
  isScanning: boolean;
  hasPendingTransaction: boolean;
  onReplay: () => void;
  t: Translate;
}

export function useContributorTour({
  currentScreen,
  isEcoBotOpen,
  isGuest,
  isManualModalOpen,
  isScanning,
  hasPendingTransaction,
  onReplay,
  t,
}: UseContributorTourOptions) {
  const [shouldShow, setShouldShow] = useState(false);
  const [visible, setVisible] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);

  const languageSwitcherRef = useRef<TourTarget>(null);
  const profileAvatarRef = useRef<TourTarget>(null);
  const impactCardRef = useRef<TourTarget>(null);
  const startScanRef = useRef<TourTarget>(null);
  const manualAddRef = useRef<TourTarget>(null);
  const locationStatusRef = useRef<TourTarget>(null);
  const recycleNowRef = useRef<TourTarget>(null);
  const recentActivityRef = useRef<TourTarget>(null);
  const dailyTipRef = useRef<TourTarget>(null);
  const cameraRef = useRef<TourTarget>(null);
  const stationsRef = useRef<TourTarget>(null);
  const cartRef = useRef<TourTarget>(null);
  const profileRef = useRef<TourTarget>(null);
  const ecoBotRef = useRef<TourTarget>(null);

  const steps = useMemo<CoachMarkStep[]>(() => [
    {
      key: "language-switcher",
      title: t("contributorTour.languageSwitcher.title"),
      description: t("contributorTour.languageSwitcher.desc"),
      targetRef: languageSwitcherRef,
    },
    {
      key: "profile-avatar",
      title: t("contributorTour.profileAvatar.title"),
      description: t("contributorTour.profileAvatar.desc"),
      targetRef: profileAvatarRef,
    },
    {
      key: "impact-card",
      title: t("contributorTour.impactCard.title"),
      description: t("contributorTour.impactCard.desc"),
      targetRef: impactCardRef,
    },
    {
      key: "start-scan",
      title: t("contributorTour.startScan.title"),
      description: isGuest ? t("contributorTour.startScan.guestDesc") : t("contributorTour.startScan.desc"),
      targetRef: startScanRef,
    },
    {
      key: "manual-add",
      title: t("contributorTour.manualAdd.title"),
      description: t("contributorTour.manualAdd.desc"),
      targetRef: manualAddRef,
    },
    {
      key: "location",
      title: t("contributorTour.location.title"),
      description: t("contributorTour.location.desc"),
      targetRef: locationStatusRef,
    },
    {
      key: "recycle-now",
      title: t("contributorTour.recycleNow.title"),
      description: t("contributorTour.recycleNow.desc"),
      targetRef: recycleNowRef,
    },
    {
      key: "recent-activity",
      title: t("contributorTour.recentActivity.title"),
      description: t("contributorTour.recentActivity.desc"),
      targetRef: recentActivityRef,
    },
    {
      key: "daily-tip",
      title: t("contributorTour.dailyTip.title"),
      description: t("contributorTour.dailyTip.desc"),
      targetRef: dailyTipRef,
    },
    {
      key: "camera",
      title: t("contributorTour.camera.title"),
      description: isGuest ? t("contributorTour.camera.guestDesc") : t("contributorTour.camera.desc"),
      targetRef: cameraRef,
    },
    {
      key: "stations-tab",
      title: t("contributorTour.stationsTab.title"),
      description: t("contributorTour.stationsTab.desc"),
      targetRef: stationsRef,
    },
    {
      key: "cart",
      title: t("contributorTour.cart.title"),
      description: t("contributorTour.cart.desc"),
      targetRef: cartRef,
    },
    {
      key: "profile",
      title: t("contributorTour.profile.title"),
      description: t("contributorTour.profile.desc"),
      targetRef: profileRef,
    },
    {
      key: "ecobot",
      title: t("contributorTour.ecobot.title"),
      description: t("contributorTour.ecobot.desc"),
      targetRef: ecoBotRef,
    },
  ], [isGuest, t]);

  useEffect(() => {
    let cancelled = false;

    AsyncStorage.getItem(CONTRIBUTOR_TOUR_STORAGE_KEY)
      .then((value) => {
        if (!cancelled) setShouldShow(value !== "true");
      })
      .catch(() => {
        if (!cancelled) setShouldShow(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      !shouldShow ||
      visible ||
      currentScreen !== "home" ||
      isScanning ||
      isEcoBotOpen ||
      isManualModalOpen ||
      hasPendingTransaction
    ) {
      return;
    }

    const timer = setTimeout(() => {
      setCurrentIndex(0);
      setVisible(true);
    }, 800);

    return () => clearTimeout(timer);
  }, [currentScreen, hasPendingTransaction, isEcoBotOpen, isManualModalOpen, isScanning, shouldShow, visible]);

  const complete = useCallback(async () => {
    setVisible(false);
    setShouldShow(false);
    setCurrentIndex(0);
    await AsyncStorage.setItem(CONTRIBUTOR_TOUR_STORAGE_KEY, "true");
  }, []);

  const replay = useCallback(async () => {
    await AsyncStorage.removeItem(CONTRIBUTOR_TOUR_STORAGE_KEY);
    setVisible(false);
    setCurrentIndex(0);
    setShouldShow(true);
    onReplay();
  }, [onReplay]);

  const dismiss = useCallback(() => {
    setVisible(false);
    setShouldShow(false);
  }, []);

  return {
    complete,
    currentIndex,
    dismiss,
    ecoBotRef,
    cameraRef,
    cartRef,
    profileRef,
    replay,
    setCurrentIndex,
    stationsRef,
    steps,
    targetRefs: {
      startScan: startScanRef,
      manualAdd: manualAddRef,
      locationStatus: locationStatusRef,
      languageSwitcher: languageSwitcherRef,
      profileAvatar: profileAvatarRef,
      impactCard: impactCardRef,
      recycleNow: recycleNowRef,
      recentActivity: recentActivityRef,
      dailyTip: dailyTipRef,
    },
    visible,
  };
}
