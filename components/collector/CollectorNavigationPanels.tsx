import { FontAwesome, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { ThemeColors } from '../../constants/Colors';
import type { RouteMetrics } from '../../lib/algorithms';
import type { Job } from '../../types';
import type { AlgorithmMode, NextTurn } from '../../types/collector';
import UserAvatar from '../UserAvatar';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

interface RouteInfo {
  distance: number;
  duration: number;
}

interface NavigationOverviewPanelProps {
  onOverview: () => void;
  metricsScope: string;
  onHeight: (height: number) => void;
  bottomInset: number;
  colors: ThemeColors;
  isDark: boolean;
  activeJob: Job;
  currentStop: number;
  totalStops: number;
  routeInfo: RouteInfo | null;
  routeMetrics: RouteMetrics | null;
  algorithmMode: AlgorithmMode;
  ecoExplanation: string;
  onShowInnovation: () => void;
  onCall: () => void;
  onChat: () => void;
  onStartRide: () => void;
}

export function NavigationOverviewPanel({
  onOverview,
  metricsScope,
  onHeight,
  bottomInset,
  colors,
  isDark,
  activeJob,
  currentStop,
  totalStops,
  routeInfo,
  routeMetrics,
  algorithmMode,
  ecoExplanation,
  onShowInnovation,
  onCall,
  onChat,
  onStartRide,
}: NavigationOverviewPanelProps) {
  const energySaved = algorithmMode === 'green' && routeMetrics?.standardEnergy
    ? Math.max(0, Math.round(
      ((routeMetrics.standardEnergy - routeMetrics.energyScore) / routeMetrics.standardEnergy) * 100
    ))
    : 0;

  return (
    <View onLayout={event => onHeight(event.nativeEvent.layout.height)} style={[styles.navPanel, { paddingBottom: bottomInset + 10, backgroundColor: isDark ? 'rgba(30,30,30,0.95)' : '#FFF' }]}>
      <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 6 }} onPress={onOverview}>
        <Ionicons name="list" size={20} color={colors.primary} />
        <Text style={{ fontWeight: '800', color: colors.primary }}>Route overview</Text>
        <Ionicons name="chevron-up" size={16} color={colors.primary} />
      </TouchableOpacity>
      <View style={styles.navHeader}>
        <UserAvatar uri={activeJob.contributorAvatar} name={activeJob.contributorName} style={styles.navAvatar} />
        <View style={{ flex: 1, marginHorizontal: 12, justifyContent: 'center' }}>
          <Text style={[styles.navName, { color: colors.text }]} numberOfLines={2} ellipsizeMode="tail">
            {activeJob.address || 'Unknown Location'}
          </Text>
          <Text style={[styles.navSub, { color: colors.textSecondary }]}>STOP {currentStop} OF {totalStops}</Text>
        </View>
        <View style={styles.statsContainer}>
          <Text style={[styles.navSub, { color: colors.textSecondary }]}>THIS LEG</Text>
          <Text style={[styles.navTime, { color: colors.primary }]}>{routeInfo ? Math.ceil(routeInfo.duration) + ' min' : '—'}</Text>
          <Text style={[styles.navDist, { color: colors.textSecondary }]}>{routeInfo ? routeInfo.distance.toFixed(2) + ' km' : '—'}</Text>
        </View>
      </View>

      {algorithmMode === 'green' && (
        <View style={[styles.impactHighlight, { backgroundColor: colors.primary + '15', flexDirection: 'column', alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 12 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <MaterialCommunityIcons name="leaf" size={16} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={[styles.impactHighlightText, { color: colors.primary, fontWeight: '600' }]}>Green Mode: Optimizing for lower energy</Text>
          </View>
          <Text style={{ fontSize: 11, color: colors.textSecondary, marginLeft: 22, lineHeight: 15 }}>{ecoExplanation}</Text>
        </View>
      )}

      {routeMetrics && (
        <View style={[styles.optimizationStats, { backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', borderColor: colors.border }]}>
          <TouchableOpacity onPress={onShowInnovation} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <Text style={[styles.optTitle, { color: colors.text, marginBottom: 0 }]}>{metricsScope === 'tail' ? 'PLAN AFTER THIS STOP' : metricsScope === 'leg' ? 'CURRENT LEG' : 'PLANNED ROUTE'}</Text>
            <MaterialCommunityIcons name="information-outline" size={18} color={colors.primary} />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
            <View style={styles.optItem}>
              <Text style={styles.optLabel}>TOTAL DISTANCE</Text>
              <Text style={[styles.optValue, { color: colors.text }]}>{(routeMetrics.distance / 1000).toFixed(2)} km</Text>
            </View>
            <View style={styles.optItem}>
              <Text style={styles.optLabel}>ELEVATION GAIN</Text>
              <Text style={[styles.optValue, { color: colors.text }]}>{routeMetrics.elevationGain.toFixed(0)} m</Text>
            </View>
            <View style={styles.optItem}>
              <Text style={styles.optLabel}>ENERGY SAVED</Text>
              <Text style={[styles.optValue, { color: colors.primary }]}>{energySaved}%</Text>
            </View>
          </View>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 12, marginTop: 5 }}>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={onCall}>
          <Ionicons name="call" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={onChat}>
          <Ionicons name="chatbubble" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.startRideButton, { backgroundColor: colors.primary }]} onPress={onStartRide}>
          <FontAwesome name="location-arrow" size={18} color="#fff" style={{ marginRight: 10 }} />
          <Text style={styles.buttonText}>START NAVIGATION</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface InternalDrivingOverlayProps {
  topInset: number;
  bottomInset: number;
  colors: ThemeColors;
  isDark: boolean;
  nextTurn: NextTurn;
  nextStepInstruction?: string;
  routeInfo: RouteInfo | null;
  northUp: boolean;
  onCompass: () => void;
  onRecenter: () => void;
  onArrived: () => void;
}

export function InternalDrivingOverlay({
  topInset,
  bottomInset,
  colors,
  isDark,
  nextTurn,
  nextStepInstruction,
  routeInfo,
  northUp,
  onCompass,
  onRecenter,
  onArrived,
}: InternalDrivingOverlayProps) {
  const eta = routeInfo && new Date(Date.now() + 60000 * routeInfo.duration)
    .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <>
      <View style={[styles.topNavContainer, { paddingTop: topInset }]}>
        <View style={styles.greenBanner}>
          <View style={styles.bannerMainContent}>
            <MaterialCommunityIcons name={nextTurn.icon} size={36} color="#fff" style={{ marginRight: 15 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.instructionMain} numberOfLines={2}>{nextTurn.instruction}</Text>
              <Text style={styles.instructionSub} numberOfLines={1}>{nextTurn.distance} • {nextTurn.subInstruction}</Text>
            </View>
          </View>
          {nextStepInstruction && (
            <View style={styles.thenBanner}><Text numberOfLines={1} style={styles.thenText}>Next · {nextStepInstruction}</Text></View>
          )}
        </View>
      </View>
      <View style={[styles.floatingRightButtons, { top: topInset + 180 }]}>
        <TouchableOpacity accessibilityLabel={northUp ? 'Follow heading' : 'Point north'} style={styles.floatingCircleBtn} onPress={onCompass}><MaterialCommunityIcons name={northUp ? 'compass' : 'compass-outline'} size={26} color="#333" /></TouchableOpacity>
      </View>
      <View style={[styles.recenterButtonPos, { bottom: 160 + bottomInset }]}>
        <TouchableOpacity style={styles.recenterButton} onPress={onRecenter}>
          <MaterialCommunityIcons name="navigation-variant" size={20} color="#1A73E8" />
          <Text style={styles.recenterText}>Re-center</Text>
        </TouchableOpacity>
      </View>
      <View style={[styles.bottomSheetNav, {
        paddingBottom: bottomInset + 10,
        backgroundColor: isDark ? '#1E201E' : '#FFF',
        borderColor: colors.border,
        borderWidth: isDark ? 1 : 0,
      }]}>
        <View style={[styles.bottomSheetContent, { flex: 1, alignItems: 'flex-start', justifyContent: 'center' }]}>
          <View style={styles.bottomStats}>
            <Text style={[styles.bottomTimeBig, { color: colors.primary }]}>{routeInfo ? Math.ceil(routeInfo.duration) + ' min' : '—'}</Text>
            <Text style={[styles.bottomTimeSmall, { fontSize: 12, textAlign: 'center', color: colors.textSecondary }]}>{routeInfo ? routeInfo.distance.toFixed(1) + ' km · ETA ' + eta : 'Awaiting route'}</Text>
          </View>
        </View>
        <TouchableOpacity style={[styles.arrivedButtonSmall, { backgroundColor: colors.primary }]} onPress={onArrived}>
          <MaterialCommunityIcons name="map-marker-check" size={20} color="#fff" style={{ marginRight: 6 }} />
          <Text style={styles.arrivedButtonSmallText}>Arrived</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}
