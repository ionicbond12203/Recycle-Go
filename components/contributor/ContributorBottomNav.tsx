import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import type { ContributorScreen } from '../../hooks/contributor/useContributorTour';
import { CONTRIBUTOR_THEME, contributorPageStyles as styles } from './contributorPageStyles';

interface ContributorBottomNavProps {
  cameraRef: React.RefObject<View | null>;
  cartCount: number;
  cartRef: React.RefObject<View | null>;
  currentScreen: ContributorScreen;
  onScan: () => void;
  onScreenChange: (screen: ContributorScreen) => void;
  profileRef: React.RefObject<View | null>;
  stationsRef: React.RefObject<View | null>;
}

export default function ContributorBottomNav({
  cameraRef,
  cartCount,
  cartRef,
  currentScreen,
  onScan,
  onScreenChange,
  profileRef,
  stationsRef,
}: ContributorBottomNavProps) {
  const { t } = useLanguage();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const theme = isDark ? CONTRIBUTOR_THEME.dark : CONTRIBUTOR_THEME.light;

  if (currentScreen === 'result' || currentScreen === 'tracking') return null;

  return (
    <>
      <View style={{ height: 100 }} />
      <View style={[styles.floatingNavContainer, { paddingBottom: insets.bottom + 10 }]}>
        <View style={[
          styles.floatingNav,
          {
            backgroundColor: isDark ? 'rgba(30,32,30,0.95)' : 'rgba(255,255,255,0.95)',
            borderColor: theme.border,
          },
        ]}>
          <TouchableOpacity onPress={() => onScreenChange('home')} style={styles.navItem}>
            <Ionicons
              name={currentScreen === 'home' ? 'home' : 'home-outline'}
              size={24}
              color={currentScreen === 'home' ? theme.primary : theme.textSecondary}
            />
            <Text style={[styles.navLabel, { color: currentScreen === 'home' ? theme.primary : theme.textSecondary }]}>
              {t('tabs.home')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity ref={stationsRef} onPress={() => onScreenChange('tracking')} style={styles.navItem}>
            <Ionicons name="location-outline" size={24} color={theme.textSecondary} />
            <Text style={[styles.navLabel, { color: theme.textSecondary }]}>{t('tabs.stations')}</Text>
          </TouchableOpacity>

          <View style={styles.centerBtnContainer}>
            <TouchableOpacity
              ref={cameraRef}
              onPress={onScan}
              style={[styles.cameraButton, { backgroundColor: '#2D5A27', borderColor: theme.background }]}
            >
              <Ionicons name="camera" size={28} color="#fff" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity ref={cartRef} onPress={() => onScreenChange('cart')} style={styles.navItem}>
            <View>
              <Ionicons
                name={currentScreen === 'cart' ? 'cart' : 'cart-outline'}
                size={24}
                color={theme.textSecondary}
              />
              {cartCount > 0 && <View style={styles.cartBadge} />}
            </View>
            <Text style={[styles.navLabel, { color: theme.textSecondary }]}>{t('tabs.store')}</Text>
          </TouchableOpacity>

          <TouchableOpacity ref={profileRef} onPress={() => onScreenChange('profile')} style={styles.navItem}>
            <Ionicons
              name={currentScreen === 'profile' ? 'person' : 'person-outline'}
              size={24}
              color={theme.textSecondary}
            />
            <Text style={[styles.navLabel, { color: theme.textSecondary }]}>{t('tabs.account')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </>
  );
}
