import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Image, Text, TouchableOpacity, View, type PanResponderInstance } from 'react-native';
import type { ThemeColors } from '../../constants/Colors';
import type { Job } from '../../types';
import type { AlgorithmMode } from '../../types/collector';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

/** 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 11 -> "11th", 22 -> "22nd". */
function toOrdinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

interface CollectorRequestPopupProps {
  colors: ThemeColors;
  isDark: boolean;
  bottom: number;
  activeJob: Job;
  activeQueue: Job[];
  routeInfo: { distance: number; duration: number } | null;
  algorithmMode: AlgorithmMode;
  algoToggleWidth: number;
  algoThumbX: number;
  algorithmModeRef: React.MutableRefObject<AlgorithmMode>;
  algoToggleWidthRef: React.MutableRefObject<number>;
  algorithmModeSwipeResponder: PanResponderInstance;
  t: (key: string) => string;
  setAlgoToggleWidth: (width: number) => void;
  setAlgoThumbX: (x: number) => void;
  selectAlgorithmMode: (mode: AlgorithmMode) => void;
  onShowDetail: () => void;
  onAddToQueue: () => void;
  onStartRoute: () => void;
  onAcceptJob: (job: Job) => void;
  onDeclineJob: () => void;
}

export default function CollectorRequestPopup({
  colors,
  isDark,
  bottom,
  activeJob,
  activeQueue,
  routeInfo,
  algorithmMode,
  algoToggleWidth,
  algoThumbX,
  algorithmModeRef,
  algoToggleWidthRef,
  algorithmModeSwipeResponder,
  t,
  setAlgoToggleWidth,
  setAlgoThumbX,
  selectAlgorithmMode,
  onShowDetail,
  onAddToQueue,
  onStartRoute,
  onAcceptJob,
  onDeclineJob,
}: CollectorRequestPopupProps) {
  const routeStopCount = activeQueue.length + (activeQueue.some((job: Job) => job.id === activeJob.id) ? 0 : 1);

  return (
    <View style={[
      styles.requestCard,
      {
        bottom,
        backgroundColor: isDark ? 'rgba(30, 32, 30, 0.98)' : 'rgba(255, 255, 255, 0.98)',
        borderColor: colors.border
      }
    ]}>
      <View style={styles.requestHeader}>
        <TouchableOpacity onPress={onShowDetail}>
          <Image
            source={{ uri: activeJob.contributorAvatar || "https://i.pravatar.cc/150?u=default" }}
            style={[styles.requestAvatar, { borderColor: isDark ? '#10B981' : '#F1F5F9' }]}
          />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={[styles.requestAddress, { color: colors.text }]} numberOfLines={1}>{activeJob.address || "Unknown Location"}</Text>
          <Text style={[styles.requestDistance, { color: colors.textSecondary }]}>
            {routeInfo ? `${(routeInfo.distance).toFixed(2)} km • ${(routeInfo.duration).toFixed(0)} min` : `${activeJob.distanceLabel}`}
          </Text>
        </View>
        <View style={[styles.queueBadge, { backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#F0FDF4' }]}>
          <Text style={[styles.queueText, { color: colors.primary }]}>{toOrdinal(routeStopCount)} Stop</Text>
        </View>
      </View>

      <View
        style={[styles.algoTogglePill, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC' }]}
        onLayout={(event) => {
          const nextWidth = event.nativeEvent.layout.width;
          if (nextWidth === algoToggleWidthRef.current) return;
          algoToggleWidthRef.current = nextWidth;
          setAlgoToggleWidth(nextWidth);
          setAlgoThumbX(algorithmModeRef.current === 'green' ? Math.max(0, (nextWidth - 8) / 2) : 0);
        }}
        {...algorithmModeSwipeResponder.panHandlers}
      >
        <View
          pointerEvents="none"
          style={[
            styles.algoSelectionThumb,
            {
              width: Math.max(0, (algoToggleWidth - 8) / 2),
              backgroundColor: isDark ? '#333' : '#FFF',
              transform: [{ translateX: algoThumbX }],
            }
          ]}
        />
        <TouchableOpacity
          style={styles.algoOption}
          onPress={() => selectAlgorithmMode('standard')}
        >
          <Text style={[styles.algoText, { color: algorithmMode === 'standard' ? colors.primary : colors.textSecondary }]}>Standard</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.algoOption}
          onPress={() => selectAlgorithmMode('green')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MaterialCommunityIcons name="leaf" size={16} color={algorithmMode === 'green' ? colors.primary : colors.textSecondary} />
            <Text style={[styles.algoText, { color: algorithmMode === 'green' ? colors.primary : colors.textSecondary }]}>Green (Eco)</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.requestButtons}>
        <TouchableOpacity
          style={[styles.acceptButton, { backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : '#DEF7EC', borderWidth: 1, borderColor: colors.primary }]}
          onPress={onAddToQueue}
        >
          <Text style={[styles.buttonText, { color: isDark ? colors.primary : '#065F46' }]}>+ Queue Post</Text>
        </TouchableOpacity>

        {activeQueue.length > 0 ? (
          <TouchableOpacity style={[styles.acceptButton, { backgroundColor: colors.primary }]} onPress={onStartRoute}>
            <Text style={styles.buttonText}>Navigate All ({routeStopCount})</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={[styles.acceptButton, { backgroundColor: colors.primary }]} onPress={() => onAcceptJob(activeJob)}>
            <Text style={styles.buttonText}>{t('actions.accept')}</Text>
          </TouchableOpacity>
        )}
      </View>
      <TouchableOpacity onPress={onDeclineJob} style={{ alignSelf: 'center', marginTop: 15 }}>
        <Text style={{ color: colors.error, fontWeight: '700', fontSize: 13 }}>{t('common.cancel').toUpperCase()}</Text>
      </TouchableOpacity>
    </View>
  );
}
