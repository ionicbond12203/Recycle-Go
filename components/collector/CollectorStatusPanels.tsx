import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, Alert, Linking, Modal, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ThemeColors } from '../../constants/Colors';
import { GameMechanics } from '../../constants/GameMechanics';
import type { Transaction } from '../../types';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

interface TripInProgressPanelProps {
  bottomInset: number;
  colors: ThemeColors;
  isReturningFromBackground: boolean;
  onArrived: () => void;
  onOpenMaps: () => void;
}

export function TripInProgressPanel({
  bottomInset,
  colors,
  isReturningFromBackground,
  onArrived,
  onOpenMaps,
}: TripInProgressPanelProps) {
  return (
    <View style={[styles.tripPanel, { paddingBottom: bottomInset + 20 }]}>
      {isReturningFromBackground ? (
        <View style={{ alignItems: 'center', paddingVertical: 30 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.tripStatusText, { marginTop: 10 }]}>Resuming...</Text>
        </View>
      ) : (
        <>
          <View style={styles.tripHeader}>
            <View style={styles.pulsingDotContainer}>
              <View style={styles.pulsingDot} />
              <Text style={styles.tripStatusText}>Trip in Progress...</Text>
            </View>
            <TouchableOpacity style={styles.reopenMapsButton} onPress={onOpenMaps}>
              <MaterialCommunityIcons name="google-maps" size={20} color="#1A73E8" />
              <Text style={styles.reopenMapsText}>Open Maps</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.tripSubText}>Navigation is active in Google Maps. Return here when you reach the location.</Text>
          <TouchableOpacity style={styles.arrivedButtonLarge} onPress={onArrived}>
            <MaterialCommunityIcons name="map-marker-check" size={24} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.buttonText}>I Have Arrived</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

interface ArrivedPanelProps {
  bottomInset: number;
  colors: ThemeColors;
  isDark: boolean;
  phoneNumber?: string;
  onChat: () => void;
  onCollected: () => void;
}

export function ArrivedPanel({ bottomInset, colors, isDark, phoneNumber, onChat, onCollected }: ArrivedPanelProps) {
  const callContributor = () => {
    if (phoneNumber) Linking.openURL(`tel:${phoneNumber}`);
    else Alert.alert("No Phone", "Contributor hasn't provided a number");
  };

  return (
    <View style={[
      styles.arrivedPanel,
      {
        bottom: 100 + bottomInset,
        backgroundColor: isDark ? 'rgba(30, 32, 30, 0.98)' : 'rgba(255, 255, 255, 0.98)',
        borderColor: colors.border,
        borderWidth: 1,
      },
    ]}>
      <Text style={[styles.arrivedTitle, { color: colors.text }]}>You have arrived</Text>
      <Text style={[styles.arrivedSub, { color: colors.textSecondary }]}>at your Recycle-Go location</Text>
      <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 5 }}>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={callContributor}>
          <Ionicons name="call" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={onChat}>
          <Ionicons name="chatbubble" size={20} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.collectedButton, { backgroundColor: colors.primary }]} onPress={onCollected}>
          <Text style={styles.buttonText}>Collected</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function SearchingPanel({ bottomInset }: { bottomInset: number }) {
  return (
    <View style={[styles.searchingPanel, { paddingBottom: bottomInset + 20 }]}>
      <View style={styles.searchingRow}>
        <ActivityIndicator size="large" color="#38761D" style={{ marginRight: 20 }} />
        <View style={{ flex: 1 }}>
          <Text style={styles.searchingTitle}>Searching...</Text>
          <Text style={styles.searchingSub}>Finding contributors</Text>
        </View>
        <View style={styles.estimatedBadge}>
          <Text style={styles.estimatedLabel}>ESTIMATED</Text>
          <Text style={styles.estimatedTime}>~ 4 min</Text>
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
      <SafeAreaView style={[styles.completedContainer, { backgroundColor: colors.primary }]}>
        <View style={styles.completedHeader}>
          <MaterialCommunityIcons name="check-decagram" size={80} color="#FFF" />
          <Text style={styles.completedBrand}>RECYCLE-GO IMPACT</Text>
        </View>
        <View style={[styles.rewardCard, { backgroundColor: isDark ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.coinIcon}>
            <MaterialCommunityIcons name="tree" size={60} color={colors.primary} />
          </View>
          <Text style={[styles.rewardTitle, { color: colors.text }]}>Mission Accomplished!</Text>
          <Text style={[styles.rewardAmount, { color: colors.primary }]}>+{points} ECO-PTS</Text>
          <Text style={{ color: colors.textSecondary, textAlign: 'center', marginBottom: 20 }}>
            You saved ~{savedCo2} kg of CO2 in this trip.
          </Text>
          <TouchableOpacity style={[styles.doneButton, { backgroundColor: colors.primary }]} onPress={onDone}>
            <Text style={styles.doneButtonText}>Back to Dashboard</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
