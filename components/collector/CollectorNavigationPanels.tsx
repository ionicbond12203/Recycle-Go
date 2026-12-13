import { useLanguage } from '../../contexts/LanguageContext';
import { pickupAddress } from '../../domain/collector/pickupRoute';
import { useCollectorText } from '../../hooks/collector/useCollectorText';
import { FontAwesome, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
  const copy = useCollectorText();
  const { t } = useLanguage();
  const energySaved = algorithmMode === 'green' && routeMetrics?.standardEnergy
    ? Math.max(0, Math.round(
      ((routeMetrics.standardEnergy - routeMetrics.energyScore) / routeMetrics.standardEnergy) * 100
    ))
    : 0;

  return (
    <View onLayout={event => onHeight(event.nativeEvent.layout.height)} style={[styles.navPanel, { paddingBottom: bottomInset + 10, backgroundColor: colors.card }]}>
      <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 6 }} onPress={onOverview}>
        <Ionicons name="list" size={20} color={colors.primary} />
        <Text style={{ fontWeight: '800', color: colors.primary }}>{copy('overview')}</Text>
        <Ionicons name="chevron-up" size={16} color={colors.primary} />
      </TouchableOpacity>
      <ScrollView style={{ flexGrow: 0 }}>
        <View style={styles.navHeader}>
          <UserAvatar uri={activeJob.contributorAvatar} name={activeJob.contributorName} style={styles.navAvatar} />
          <View style={{ flex: 1, marginHorizontal: 12, justifyContent: 'center' }}>
            <Text style={[styles.navName, { color: colors.text }]} selectable>
              {pickupAddress(activeJob)}
            </Text>
            <Text style={[styles.navSub, { color: colors.textSecondary }]}>{copy('progress', { n: currentStop, total: totalStops })}</Text>
          </View>
          <View style={styles.statsContainer}>
            <Text style={[styles.navSub, { color: colors.textSecondary }]}>{copy('leg')}</Text>
            <Text style={[styles.navTime, { color: colors.primary }]}>{routeInfo ? copy('minutes', { n: Math.ceil(routeInfo.duration) }) : '—'}</Text>
            <Text style={[styles.navDist, { color: colors.textSecondary }]}>{routeInfo ? routeInfo.distance.toFixed(2) + ' km' : '—'}</Text>
          </View>
        </View>

        {algorithmMode === 'green' && (
          <View style={[styles.impactHighlight, { backgroundColor: colors.primary + '15', flexDirection: 'column', alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 12 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
              <MaterialCommunityIcons name="leaf" size={16} color={colors.primary} style={{ marginRight: 6 }} />
              <Text style={[styles.impactHighlightText, { flexShrink: 1, color: colors.primary, fontWeight: '600' }]}>{copy('eco')}</Text>
            </View>
            <Text style={{ fontSize: 11, color: colors.textSecondary, marginLeft: 22, lineHeight: 15 }}>{ecoExplanation}</Text>
          </View>
        )}

        {routeMetrics && (
          <View style={[styles.optimizationStats, { backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', borderColor: colors.border }]}>
            <TouchableOpacity onPress={onShowInnovation} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={[styles.optTitle, { color: colors.text, marginBottom: 0 }]}>{metricsScope === 'tail' ? copy('tail') : metricsScope === 'leg' ? copy('current') : copy('plan')}</Text>
              <MaterialCommunityIcons name="information-outline" size={18} color={colors.primary} />
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={styles.optItem}>
                <Text style={[styles.optLabel, { color: colors.textSecondary }]}>{copy('distance')}</Text>
                <Text style={[styles.optValue, { color: colors.text }]}>{(routeMetrics.distance / 1000).toFixed(2)} km</Text>
              </View>
              <View style={styles.optItem}>
                <Text style={[styles.optLabel, { color: colors.textSecondary }]}>{copy('ascent')}</Text>
                <Text style={[styles.optValue, { color: colors.text }]}>{routeMetrics.elevationGain.toFixed(0)} m</Text>
              </View>
              <View style={styles.optItem}>
                <Text style={[styles.optLabel, { color: colors.textSecondary }]}>{copy('saved')}</Text>
                <Text style={[styles.optValue, { color: colors.primary }]}>{energySaved}%</Text>
              </View>
            </View>
          </View>
        )}

      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 5 }}>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: colors.backgroundSecondary }]} accessibilityLabel={t('collector.call')} onPress={onCall}>
          <Ionicons name="call" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: colors.backgroundSecondary }]} accessibilityLabel={t('collector.chatAction')} onPress={onChat}>
          <Ionicons name="chatbubble" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.startRideButton, { backgroundColor: colors.primary }]} onPress={onStartRide}>
          <FontAwesome name="location-arrow" size={18} color={colors.textInverse} />
          <Text style={[styles.buttonText, { color: colors.textInverse }]}>{copy('start')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface InternalDrivingOverlayProps {
  topInset: number;
  bottomInset: number;
  arrival: { enabled: boolean; hint: string };
  following: boolean;
  green: boolean;
  address: string;
  nextTurn: NextTurn;
  nextStepInstruction?: string;
  routeInfo: RouteInfo | null;
  northUp: boolean;
  onCompass: () => void;
  onRecenter: () => void;
  onOverview: () => void;
  onArrived: () => void;
  onExit: () => void;
}

export function InternalDrivingOverlay({
  topInset, bottomInset, arrival, following, green, address, nextTurn, nextStepInstruction,
  routeInfo, northUp, onCompass, onRecenter, onOverview, onArrived, onExit,
}: InternalDrivingOverlayProps) {
  const copy = useCollectorText();
  useKeepAwake();
  const [footerHeight, setFooterHeight] = React.useState(100);
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const eta = routeInfo && new Date(now + 60000 * routeInfo.duration)
    .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const distance = routeInfo && (routeInfo.distance < 1
    ? Math.round(routeInfo.distance * 1000) + ' m' : routeInfo.distance.toFixed(1) + ' km');
  return (
    <>
      <View pointerEvents="none" style={[nav.banner, { top: topInset + 8 }]}>
        <View style={nav.row}>
          <MaterialCommunityIcons name={arrival.enabled ? 'map-marker-check' : nextTurn.icon} size={42} color="#fff" />
          <View style={{ flex: 1 }}>
            <Text style={nav.instruction} numberOfLines={2}>{arrival.enabled ? copy('nearby') : nextTurn.instruction}</Text>
            <Text style={nav.sub} numberOfLines={2}>{arrival.enabled ? address : [nextTurn.distance, nextTurn.subInstruction].filter(Boolean).join(' ')}</Text>
          </View>
        </View>
        {!arrival.enabled && nextTurn.distance && nextStepInstruction ? (
          <Text numberOfLines={1} style={nav.then}>{copy('then')} · {nextStepInstruction}</Text>
        ) : null}
      </View>
      <View style={[nav.controls, { bottom: footerHeight + 12 }]}>
        <TouchableOpacity accessibilityLabel={northUp ? copy('follow') : copy('north')} style={nav.circle} onPress={onCompass}>
          <MaterialCommunityIcons name={northUp ? 'compass' : 'compass-outline'} size={27} color={northUp ? '#60EACA' : '#fff'} />
        </TouchableOpacity>
        <TouchableOpacity accessibilityLabel={copy('overview')} style={nav.circle} onPress={onOverview}>
          <MaterialCommunityIcons name="map-marker-path" size={26} color="#fff" />
        </TouchableOpacity>
      </View>
      {!following && (
        <TouchableOpacity style={[nav.recenter, { bottom: footerHeight + 12 }]} onPress={onRecenter}>
          <MaterialCommunityIcons name="navigation-variant" size={22} color="#62E7FC" />
          <Text style={nav.recenterText}>{copy('center')}</Text>
        </TouchableOpacity>
      )}
      <View onLayout={e => setFooterHeight(e.nativeEvent.layout.height)} style={[nav.footer, { paddingBottom: bottomInset + 8 }]}>
        <TouchableOpacity accessibilityLabel={copy('exitGuidance')} style={nav.exit} onPress={onExit}>
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
        <View style={nav.stats}>
          <View style={nav.timeRow}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={nav.time}>
              {arrival.enabled ? copy('at') : routeInfo ? copy('minutes', { n: Math.ceil(routeInfo.duration) }) : '—'}
            </Text>
            {green && <MaterialCommunityIcons name="leaf" size={18} color="#81E6AE" />}
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={nav.eta}>
            {arrival.enabled ? copy('confirm') : routeInfo ? distance + '  ·  ' + eta : copy('awaiting')}
          </Text>
        </View>
        <View style={nav.confirm}>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !arrival.enabled }}
            accessibilityHint={arrival.hint} disabled={!arrival.enabled} onPress={onArrived}
            style={[nav.arrive, arrival.enabled && { backgroundColor: '#81E6AE' }]}>
            <MaterialCommunityIcons name={arrival.enabled ? 'map-marker-check' : 'lock-outline'}
              size={17} color={arrival.enabled ? '#093729' : '#BECAD9'} />
            <Text style={[nav.arriveText, arrival.enabled && { color: '#093729' }]}>{copy('arrive')}</Text>
          </TouchableOpacity>
          {!arrival.enabled && <Text style={nav.hint}>{arrival.hint}</Text>}
        </View>
      </View>
    </>
  );
}

const nav = StyleSheet.create({
  banner: { position: 'absolute', left: 12, right: 12, backgroundColor: '#006561', borderRadius: 20,
    elevation: 7, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 16 },
  instruction: { color: '#fff', fontSize: 22, lineHeight: 27, fontWeight: '700' },
  sub: { color: '#C5F4EB', fontSize: 16, fontWeight: '600', marginTop: 3 },
  then: { backgroundColor: '#004D4B', color: '#E3FAF5', fontSize: 15, paddingHorizontal: 18, paddingVertical: 10 },
  controls: { position: 'absolute', right: 14, gap: 12 },
  circle: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#0D1B2B', elevation: 5 },
  recenter: { position: 'absolute', left: 14, flexDirection: 'row', gap: 7, alignItems: 'center',
    backgroundColor: '#0D1B2B', borderRadius: 25, paddingHorizontal: 18, height: 48, elevation: 5 },
  recenterText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center',
    borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: '#0B1624',
    paddingTop: 12, paddingHorizontal: 16, gap: 8, elevation: 10 },
  exit: { borderColor: '#64748B', borderWidth: 1, borderRadius: 25, height: 48, width: 48,
    alignItems: 'center', justifyContent: 'center' },
  stats: { flex: 1, alignItems: 'center' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  time: { color: '#81E6AE', fontSize: 27, fontWeight: '700', fontVariant: ['tabular-nums'] },
  eta: { color: '#E1EAF5', fontSize: 15, fontWeight: '500', marginTop: 3 },
  confirm: { width: '36%', alignItems: 'center' },
  arrive: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, width: '100%',
    borderRadius: 24, backgroundColor: '#26374B', minHeight: 48 },
  arriveText: { flexShrink: 1, textAlign: 'center', color: '#BECAD9', fontSize: 16, fontWeight: '800' },
  hint: { color: '#BDCDDE', marginTop: 4, textAlign: 'center', fontSize: 12 },
});
