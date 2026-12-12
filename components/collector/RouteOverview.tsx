import { collectorStyles as ui } from './collectorStyles';
import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { pickupAddress } from '../../domain/collector/pickupRoute';
import { getHaversineDistance } from '../../domain/geo/distance';
import type { Coordinate } from '../../types/collector';
import type { Job } from '../../types';

interface Props {
  queue: Job[];
  origin: Coordinate | null;
  completed: number;
  history: string[];
  total: number;
  trip: { distance: number; duration: number } | null;
  busy: boolean;
  onClose: () => void;
  onFocus: (job?: Job) => void;
  onSkip: (job: Job) => void;
  onOptimize: () => void;
}

export default function RouteOverview({
  queue, origin, completed, history, total, trip, busy, onClose, onFocus, onSkip, onOptimize,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const skipped = total - completed - queue.length;
  // Skipping a stop can invalidate road segments. Keep previews local until
  // a complete set of legs is available again.
  const directKm = origin && queue.reduce((sum, job, i) => {
    const from = i === 0 ? origin : queue[i - 1];
    return sum + getHaversineDistance(from.latitude, from.longitude, job.latitude, job.longitude) / 1000;
  }, 0);
  const primary = { textAlign: 'center' as const, color: colors.primary, fontWeight: '800' as const };
  const muted = { color: colors.textSecondary, fontSize: 13 };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={busy ? () => {} : onClose}>
      <View style={styles.overlay}>
        <Pressable style={{ flex: 1 }} disabled={busy} onPress={onClose} accessibilityLabel="Close route" />
        <View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.row}>
            <Text style={[styles.title, { color: colors.text }]}>Route overview</Text>
            <TouchableOpacity disabled={busy} hitSlop={10} accessibilityLabel="Close" onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>
          <Text style={muted}>{completed} completed · {queue.length} remaining{skipped > 0 ? ' · ' + skipped + ' removed' : ''}</Text>
          <Text style={[primary, { marginVertical: 10 }]}>
            {trip ? trip.distance.toFixed(2) + ' km · ' + Math.ceil(trip.duration) + ' min remaining' : directKm != null ? directKm.toFixed(2) + ' km · straight-line estimate' : 'Waiting for GPS'}
          </Text>
          <ScrollView style={{ flexShrink: 1 }}>
            {Array.from({ length: completed }, (_, i) => (
              <View key={i} style={styles.row}>
                <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
                <Text numberOfLines={1} style={[muted, { flex: 1 }]}>{history[i] || 'Stop ' + (i + 1)}</Text>
              </View>
            ))}
            {queue.map((job, index) => (
              <View key={job.id} style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
                <Text style={[styles.number, { backgroundColor: index ? '#047857' : '#C2410C' }]}>{completed + index + 1}</Text>
                <TouchableOpacity disabled={busy} style={{ flex: 1 }} onPress={() => onFocus(job)}>
                  <Text style={{ fontWeight: '700', color: colors.text }} numberOfLines={2}>{pickupAddress(job)}</Text>
                  <Text style={muted}>{index === 0 ? 'Current destination' : 'View on map'}</Text>
                </TouchableOpacity>
                {index > 0 && <TouchableOpacity disabled={busy} hitSlop={8} onPress={() => onSkip(job)}>
                  <Text style={primary}>Skip</Text>
                </TouchableOpacity>}
              </View>
            ))}
          </ScrollView>
          <View style={styles.row}>
            <TouchableOpacity disabled={busy} style={[styles.action, { borderColor: colors.border, borderWidth: 1 }]} onPress={() => onFocus()}>
              <Text style={primary}>View route</Text>
            </TouchableOpacity>
            {queue.length > 2 && <TouchableOpacity disabled={busy} style={[styles.action, { backgroundColor: colors.primary }]} onPress={onOptimize}>
              <Text style={{ ...ui.label, color: colors.textInverse }}>{busy ? 'Checking…' : 'Re-optimize'}</Text>
            </TouchableOpacity>}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.25)' },
  sheet: { maxHeight: '84%', padding: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  title: { fontSize: 22, fontWeight: '900', flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  number: { width: 30, lineHeight: 30, borderRadius: 15, overflow: 'hidden', color: '#FFF', textAlign: 'center', fontWeight: '800' },
  action: { ...ui.action, flex: 1 },
});
