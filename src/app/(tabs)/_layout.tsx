/**
 * @fileoverview Tab Navigator Layout for Collector Role
 *
 * This layout defines the bottom tab navigation structure for collectors.
 * It uses expo-router's file-based routing where each Tab.Screen corresponds
 * to a file in the (tabs) directory.
 *
 * @remarks
 * The tab bar is intentionally hidden on the home screen (map view) to maximize
 * screen real estate for the interactive map. Other screens display the tab bar
 * normally.
 *
 * @see {@link https://docs.expo.dev/router/advanced/tabs/} for Expo Router tabs documentation
 */

import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { CollectorStatsContext, useAccountStats } from '../../hooks/collector/useCollectorStats';
import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * Root layout component for the collector's tab navigation.
 *
 * @returns The tab navigator wrapped in a SafeAreaView for proper device inset handling.
 *
 * @remarks
 * The map uses the full viewport. The floating tab bar and scrollable screens
 * each reserve the bottom inset so the last row stays above the controls.
 *
 * Why theme context is used:
 * - All colors are derived from ThemeContext to support light/dark mode switching
 * - Prevents hardcoded color values that would break theme consistency
 */
export default function TabLayout() {
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const stats = useAccountStats(user?.id);
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={[]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <CollectorStatsContext.Provider value={stats}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: colors.primary,
            tabBarInactiveTintColor: colors.textSecondary,
            tabBarShowLabel: true,

            /**
             * Premium Floating Tab Bar Styling
             * Matches the Contributor's aesthetic with absolute positioning,
             * translucency, and a rounded pill container.
             */
            tabBarStyle: {
              position: 'absolute',
              bottom: insets.bottom + 10,
              marginHorizontal: 24,
              height: 68,
              borderRadius: 34,
              backgroundColor: isDark ? 'rgba(30, 32, 30, 0.95)' : 'rgba(255, 255, 255, 0.95)',
              borderTopWidth: 0,
              borderWidth: 1,
              borderColor: colors.border,
              shadowColor: "#000",
              shadowOpacity: 0.1,
              shadowRadius: 20,
              elevation: 10,
              paddingBottom: 10,
              paddingTop: 10,
            },

            tabBarLabelStyle: {
              fontSize: 10,
              fontWeight: '700',
              marginBottom: 4,
            }
          }}>

          {/*
            HOME TAB - Collector Map View
            tabBarStyle: { display: 'none' } hides the tab bar on this screen
            to maximize map visibility and provide an immersive experience.
          */}
          <Tabs.Screen
            name="home"
            options={{
              title: t('tabs.home'),
              tabBarIcon: ({ color }) => <Ionicons name="home" size={24} style={{ color }} />,
              tabBarStyle: { display: 'none' } // Hidden for full-screen map UX
            }}
          />

          {/* EARNINGS TAB - Displays collector's earnings history and pending payouts */}
          <Tabs.Screen
            name="earnings"
            options={{
              title: t('tabs.earnings'),
              tabBarIcon: ({ color }) => <Ionicons name="wallet-outline" size={24} style={{ color }} />,
            }}
          />

          {/* ACCOUNT TAB - Profile settings, preferences, and logout functionality */}
          <Tabs.Screen
            name="account"
            options={{
              title: t('tabs.account'),
              tabBarIcon: ({ color }) => <Ionicons name="person-outline" size={24} style={{ color }} />,
            }}
          />
        </Tabs>
      </CollectorStatsContext.Provider>
    </SafeAreaView>
  );
}
