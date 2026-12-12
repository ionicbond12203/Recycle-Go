import { useTheme } from '../../contexts/ThemeContext';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ThemeColors } from '../../constants/Colors';
import { GameMechanics } from '../../constants/GameMechanics';
import type { Transaction } from '../../types';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

interface TripInProgressPanelProps {
  bottomInset: number;
  colors: ThemeColors;
  isReturningFromBackground: boolean;
  arrival: { enabled: boolean; hint: string };
  onArrived: () => void;
  onInternal: () => void;
  progress: { current: number; total: number };
  address: string;
  onOpenMaps: () => void;
}

export function TripInProgressPanel({
  bottomInset,
  colors,
  isReturningFromBackground,
  arrival,
  onArrived,
  onOpenMaps,
  onInternal,
  address,
  progress,
}: TripInProgressPanelProps) {
  return (
    <View style={[styles.tripPanel, { backgroundColor: colors.card, paddingBottom: bottomInset + 20 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MaterialCommunityIcons name="google-maps" size={24} color="#1A73E8" />
        <Text style={{ flexShrink: 1, color: colors.textSecondary, fontWeight: '800' }}>Google Maps · Stop {progress.current} of {progress.total}</Text>
        {isReturningFromBackground && <ActivityIndicator color={colors.primary} />}
      </View>
      <Text numberOfLines={2} style={[styles.tripStatusText, { color: colors.text, marginTop: 8 }]}>{address}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 16 }}>
        <TouchableOpacity style={[styles.reopenMapsButton, { backgroundColor: colors.backgroundSecondary }]} onPress={onOpenMaps}>
          <Text style={[styles.reopenMapsText, { color: colors.primary }]}>Open Maps</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.reopenMapsButton, { backgroundColor: colors.backgroundSecondary }]} onPress={onInternal}>
          <Text style={[styles.reopenMapsText, { color: colors.primary }]}>In-app map</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity accessibilityRole="button" disabled={!arrival.enabled}
        style={[styles.arrivedButtonLarge, { backgroundColor: arrival.enabled ? colors.primary : '#475569' }]} onPress={onArrived}>
        <Text style={[styles.buttonText, { color: arrival.enabled ? colors.textInverse : '#FFF' }]}>{arrival.enabled ? 'I Have Arrived' : arrival.hint}</Text>
      </TouchableOpacity>
    </View>
  );
}

export function SearchingPanel({ bottomInset, planning }: { bottomInset: number; planning: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.searchingPanel, { backgroundColor: colors.card, paddingBottom: bottomInset + 20 }]}>
      <View style={styles.searchingRow}>
        <ActivityIndicator size="large" color={colors.primary} style={{ marginRight: 20 }} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.searchingTitle, { color: colors.text }]}>{planning ? 'Preparing route…' : 'Finding pickups…'}</Text>
          <Text style={[styles.searchingSub, { color: colors.textSecondary }]}>{planning ? 'Checking availability' : 'Checking within 10 km of your location'}</Text>
        </View>
      </View>
    </View>
  );
}

interface CompletedScreenProps {
  colors: ThemeColors;
  isDark: boolean;
  lastTransaction: Transaction | null;
  onDone: () => void;
}

export function CompletedScreen({ colors, isDark, lastTransaction, onDone }: CompletedScreenProps) {
  const points = lastTransaction ? Math.round(lastTransaction.weight_kg * GameMechanics.POINTS.PER_KG) : 50;
  const savedCo2 = lastTransaction ? (lastTransaction.weight_kg * GameMechanics.POINTS.CO2_PER_KG).toFixed(1) : '2.5';

  return (
    <Modal visible animationType="slide" transparent={false}>
      <SafeAreaView style={[styles.completedContainer, { backgroundColor: isDark ? colors.background : colors.primary }]}>
        <View style={styles.completedHeader}>
          <MaterialCommunityIcons name="check-decagram" size={80} color="#FFF" />
          <Text style={styles.completedBrand}>RECYCLE-GO IMPACT</Text>
        </View>
        <View style={[styles.rewardCard, { backgroundColor: colors.card }]}>
          <View style={styles.coinIcon}>
            <MaterialCommunityIcons name="tree" size={60} color={colors.primary} />
          </View>
          <Text style={[styles.rewardTitle, { color: colors.text }]}>Mission Accomplished!</Text>
          <Text style={[styles.rewardAmount, { color: colors.primary }]}>+{points} ECO-PTS</Text>
          <Text style={{ color: colors.textSecondary, textAlign: 'center', marginBottom: 20 }}>
            You saved ~{savedCo2} kg of CO2 in this trip.
          </Text>
          <TouchableOpacity style={[styles.doneButton, { backgroundColor: colors.primary }]} onPress={onDone}>
            <Text style={[styles.doneButtonText, { color: colors.textInverse }]}>Back to Dashboard</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
