import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, BackHandler, Image, Linking, Modal, Text, TouchableOpacity, View } from 'react-native';

import CartView from '../components/contributor/CartView';
import ChatModal from '../components/contributor/ChatModal';
import ContributorBottomNav from '../components/contributor/ContributorBottomNav';
import { CONTRIBUTOR_THEME, contributorPageStyles as styles } from '../components/contributor/contributorPageStyles';
import HomeView from '../components/contributor/HomeView';
import ManualItemEntryModal from '../components/contributor/ManualItemEntryModal';
import ProfileView from '../components/contributor/ProfileView';
import ScannerView from '../components/contributor/ScannerView';
import ScanResultView from '../components/contributor/ScanResultView';
import TrackingView from '../components/contributor/TrackingView';
import TransactionVerificationModal from '../components/contributor/TransactionVerificationModal';
import EcoBot from '../components/EcoBot';
import CoachMarkOverlay from '../components/onboarding/CoachMarkOverlay';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { useContributorChat } from '../hooks/contributor/useContributorChat';
import { useContributorPickup } from '../hooks/contributor/useContributorPickup';
import { useContributorTracking } from '../hooks/contributor/useContributorTracking';
import { useContributorTransactions } from '../hooks/contributor/useContributorTransactions';
import { type ContributorScreen, useContributorTour } from '../hooks/contributor/useContributorTour';
import { useScanCart } from '../hooks/contributor/useScanCart';

export default function ContributorPage() {
  const router = useRouter();
  const { user, profile, isGuest, signOut } = useAuth();
  const { isDark } = useTheme();
  const { t } = useLanguage();
  const [currentScreen, setCurrentScreen] = useState<ContributorScreen>('home');
  const [isEcoBotOpen, setIsEcoBotOpen] = useState(false);

  const promptGuestSignIn = useCallback(() => {
    Alert.alert(
      'Sign In Required',
      'You need to sign in to request a pickup and earn rewards.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign In',
          onPress: async () => {
            await signOut();
            router.replace('/login');
          },
        },
      ],
    );
  }, [router, signOut]);

  const {
    deviceId,
    isActive,
    location,
    requestPickup,
    setIsActive,
  } = useContributorPickup({
    isGuest,
    onSignInRequired: promptGuestSignIn,
    t,
    user,
  });

  const {
    cancelScanResult,
    cart,
    clearCart,
    handleAddToCart,
    handleManualAdd,
    handleScan,
    isManualModalOpen,
    isScanning,
    scannedItem,
    setIsScanning,
    setManualModalOpen,
    setShowSuccessModal,
    showSuccessModal,
    startScanning,
    updateCartQuantity,
  } = useScanCart({
    deviceId,
    isGuest,
    onScreenChange: setCurrentScreen,
    onSignInRequired: promptGuestSignIn,
    t,
    user,
  });

  const {
    clearTrackingState,
    collectorAvatar,
    collectorLocation,
    collectorName,
    collectorPhone,
    currentCollectorId,
    recoverAssignedCollector,
    rememberCollector,
    routeInfo,
    setRouteInfo,
  } = useContributorTracking({
    currentScreen,
    deviceId,
    onCollectionCompleted: clearCart,
    setCurrentScreen,
    setIsActive,
  });

  const {
    isChatOpen,
    messages,
    sendMessage,
    setIsChatOpen,
  } = useContributorChat({
    currentCollectorId,
    deviceId,
    onCollectorDiscovered: rememberCollector,
  });

  const handleVerified = useCallback(() => {
    clearCart();
    setIsActive(false);
    clearTrackingState();
    setCurrentScreen('home');
  }, [clearCart, clearTrackingState, setIsActive]);

  const handleTourReplay = useCallback(() => {
    setCurrentScreen('home');
  }, []);

  const {
    declineTransaction,
    globalStats,
    isVerifying,
    pendingTransaction,
    recentTransactions,
    verifyTransaction,
  } = useContributorTransactions({
    cartItemCount: cart.length,
    onActiveStateChange: setIsActive,
    onAssignmentRecovered: recoverAssignedCollector,
    onVerified: handleVerified,
    t,
    user,
  });

  const {
    cameraRef: tourCameraRef,
    cartRef: tourCartRef,
    complete: completeContributorTour,
    currentIndex: contributorTourIndex,
    dismiss: dismissContributorTour,
    ecoBotRef: tourEcoBotRef,
    profileRef: tourProfileRef,
    replay: replayContributorTour,
    setCurrentIndex: setContributorTourIndex,
    stationsRef: tourStationsRef,
    steps: contributorTourSteps,
    targetRefs: tourTargetRefs,
    visible: showContributorTour,
  } = useContributorTour({
    currentScreen,
    hasPendingTransaction: !!pendingTransaction,
    isEcoBotOpen,
    isGuest,
    isManualModalOpen,
    isScanning,
    onReplay: handleTourReplay,
    t,
  });

  useEffect(() => {
    const onBackPress = () => {
      if (showContributorTour) {
        dismissContributorTour();
        return true;
      }
      if (isScanning) {
        setIsScanning(false);
        return true;
      }
      if (isEcoBotOpen) {
        setIsEcoBotOpen(false);
        return true;
      }
      if (currentScreen !== 'home') {
        setCurrentScreen('home');
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => backHandler.remove();
  }, [currentScreen, dismissContributorTour, isEcoBotOpen, isScanning, setIsScanning, showContributorTour]);

  const handleRequestPickup = useCallback(async () => {
    const requestCreated = await requestPickup();
    if (requestCreated) clearCart();
    return requestCreated;
  }, [clearCart, requestPickup]);

  const handleAgentRequestPickup = useCallback(() => {
    setIsEcoBotOpen(false);

    if (isGuest || !user) {
      promptGuestSignIn();
      return;
    }

    if (isActive || currentCollectorId) {
      setCurrentScreen('tracking');
      return;
    }

    if (cart.length === 0) {
      Alert.alert(
        t('cart.emptyTitle'),
        t('cart.emptyDesc'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('cart.startScanning'), onPress: startScanning },
        ],
      );
      return;
    }

    Alert.alert(
      t('tracking.confirmPickup'),
      `${cart.length} ${t('cart.items')} · ${t('tracking.shareInstruction')}`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('actions.submitRequest'),
          onPress: async () => {
            const requestCreated = await handleRequestPickup();
            if (requestCreated) setCurrentScreen('tracking');
          },
        },
      ],
    );
  }, [cart.length, currentCollectorId, handleRequestPickup, isActive, isGuest, promptGuestSignIn, startScanning, t, user]);

  const handleCallCollector = useCallback(() => {
    if (collectorPhone) {
      void Linking.openURL(`tel:${collectorPhone}`);
    } else {
      Alert.alert('No Phone Number', 'The collector has not provided a contact number.');
    }
  }, [collectorPhone]);

  const theme = isDark ? CONTRIBUTOR_THEME.dark : CONTRIBUTOR_THEME.light;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {currentScreen === 'home' && (
        <HomeView
          stats={globalStats}
          userLocation={location}
          avatarUrl={profile?.avatar_url}
          recentTransactions={recentTransactions}
          onStartScan={startScanning}
          onManualAdd={() => setManualModalOpen(true)}
          onProfilePress={() => setCurrentScreen('profile')}
          activeTourStepKey={showContributorTour ? contributorTourSteps[contributorTourIndex]?.key : null}
          tourTargetRefs={tourTargetRefs}
        />
      )}

      {currentScreen === 'result' && scannedItem && (
        <ScanResultView
          item={scannedItem}
          onAddToCart={handleAddToCart}
          onCancel={cancelScanResult}
        />
      )}

      {currentScreen === 'cart' && (
        <CartView
          cart={cart}
          isLocked={isActive || !!currentCollectorId}
          onUpdateQuantity={updateCartQuantity}
          onAddMore={startScanning}
          onReviewAddress={async () => {
            if (isGuest || !user) {
              promptGuestSignIn();
              return;
            }
            if (isActive || currentCollectorId) {
              setCurrentScreen('tracking');
              return;
            }
            const requestCreated = await handleRequestPickup();
            if (requestCreated) setCurrentScreen('tracking');
          }}
          onBack={() => setCurrentScreen('home')}
        />
      )}

      {currentScreen === 'tracking' && (
        <TrackingView
          userLocation={location}
          collectorLocation={collectorLocation}
          routeInfo={routeInfo}
          onOpenChat={() => setIsChatOpen(true)}
          onCallCollector={handleCallCollector}
          onBack={() => setCurrentScreen('cart')}
          setRouteInfo={setRouteInfo}
          onConfirmCollection={cart.length > 0
            ? () => Alert.alert('Waiting for Collector', t('messages.waitingForVerification'))
            : undefined}
          collectorName={collectorName || undefined}
          collectorAvatar={collectorAvatar || undefined}
          isRequestActive={isActive}
        />
      )}

      {currentScreen === 'profile' && (
        <ProfileView
          stats={globalStats}
          onViewHistory={() => {
            setCurrentScreen('home');
            Alert.alert(t('common.tip'), t('messages.scrollTip'));
          }}
          onReplayOnboarding={replayContributorTour}
        />
      )}

      <ContributorBottomNav
        cameraRef={tourCameraRef}
        cartCount={cart.length}
        cartRef={tourCartRef}
        currentScreen={currentScreen}
        onScan={startScanning}
        onScreenChange={setCurrentScreen}
        profileRef={tourProfileRef}
        stationsRef={tourStationsRef}
      />

      <Modal visible={showSuccessModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.successCard, { backgroundColor: theme.card }]}>
            <View style={[
              styles.successImageCircle,
              {
                backgroundColor: isDark ? '#1a331a' : '#E8F5E9',
                borderColor: theme.card,
              },
            ]}>
              <Image source={{ uri: scannedItem?.imageUri }} style={styles.successImage} />
            </View>
            <Text style={[styles.successTitle, { color: theme.text }]}>{t('actions.success')}</Text>
            <TouchableOpacity
              style={[styles.primaryButton, { width: '100%', marginTop: 20, backgroundColor: theme.primary }]}
              onPress={() => {
                setShowSuccessModal(false);
                setCurrentScreen('cart');
              }}
            >
              <View style={styles.badgeBtn}>
                <View style={styles.countBadge}><Text style={styles.countText}>{cart.length}</Text></View>
                <Text style={styles.primaryButtonText}>{t('actions.viewCart')}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <TransactionVerificationModal
        transaction={pendingTransaction}
        isSubmitting={isVerifying}
        onConfirm={verifyTransaction}
        onDecline={declineTransaction}
      />

      <ChatModal
        visible={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        messages={messages}
        currentUserId={deviceId}
        onSendMessage={sendMessage}
      />

      <EcoBot
        visible={isEcoBotOpen}
        onClose={() => setIsEcoBotOpen(false)}
        userStats={globalStats}
        cartItemCount={cart.length}
        isPickupActive={isActive || !!currentCollectorId}
        onScan={() => {
          setIsEcoBotOpen(false);
          startScanning();
        }}
        onOpenCart={() => {
          setIsEcoBotOpen(false);
          setCurrentScreen('cart');
        }}
        onViewProfile={() => {
          setIsEcoBotOpen(false);
          setCurrentScreen('profile');
        }}
        onTrack={() => {
          setIsEcoBotOpen(false);
          setCurrentScreen('tracking');
        }}
        onRequestPickup={handleAgentRequestPickup}
      />

      <ManualItemEntryModal
        visible={isManualModalOpen}
        onClose={() => setManualModalOpen(false)}
        onAdd={handleManualAdd}
      />

      {currentScreen === 'home' && (
        <View style={styles.ecoFabTarget}>
          <TouchableOpacity
            ref={tourEcoBotRef}
            style={[styles.ecoFab, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => setIsEcoBotOpen(true)}
          >
            <Text style={{ fontSize: 28 }}>🤖</Text>
          </TouchableOpacity>
        </View>
      )}

      <CoachMarkOverlay
        visible={showContributorTour}
        steps={contributorTourSteps}
        currentIndex={contributorTourIndex}
        accentColor={theme.primary}
        cardColor={theme.card}
        textColor={theme.text}
        textSecondaryColor={theme.textSecondary}
        labels={{
          back: t('contributorTour.actions.back'),
          next: t('contributorTour.actions.next'),
          skip: t('contributorTour.actions.skip'),
          done: t('contributorTour.actions.done'),
        }}
        onBack={() => setContributorTourIndex((index) => Math.max(0, index - 1))}
        onNext={() => setContributorTourIndex((index) => Math.min(contributorTourSteps.length - 1, index + 1))}
        onSkip={completeContributorTour}
        onDone={completeContributorTour}
      />

      {isScanning && (
        <Modal visible animationType="slide">
          <ScannerView onScan={handleScan} onClose={() => setIsScanning(false)} />
        </Modal>
      )}
    </View>
  );
}
