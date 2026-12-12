import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import type { PickupIssue } from '../../domain/collector/pickupRoute';
import type { Job } from '../../types';
import UserAvatar from '../UserAvatar';

interface ArrivalProps {
  job: Job;
  progress: { current: number; total: number };
  bottomInset: number;
  issue?: PickupIssue;
  onIssue: (issue?: PickupIssue) => void;
  onHeight: (height: number) => void;
  onCall: () => void;
  onChat: () => void;
  onNavigate: () => void;
  onWeigh: () => void;
}

export function pickupAddress(job: Job) {
  const address = job.address?.trim();
  return address && address !== 'Tap to view address' && address !== 'Unknown Location'
    ? address
    : `${job.latitude.toFixed(5)}, ${job.longitude.toFixed(5)}`;
}

export default function ArrivalPanel({
  job, progress, bottomInset, issue, onIssue, onHeight, onCall, onChat, onNavigate, onWeigh,
}: ArrivalProps) {
  const { t } = useLanguage();
  const { colors, isDark } = useTheme();
  const { height } = useWindowDimensions();
  const name = job.contributorName && job.contributorName !== 'Contributor'
    ? job.contributorName : t('collector.pickupName');
  const actions = [
    { icon: 'call-outline', label: t('collector.call'), press: onCall },
    { icon: 'chatbubble-ellipses-outline', label: t('collector.chatAction'), press: onChat },
    { icon: 'navigate-outline', label: t('collector.navigateAgain'), press: onNavigate },
  ] as const;
  const report = () => Alert.alert(t('collector.problem'), t('collector.contactHelp'), [
    { text: t('collector.absent'), onPress: () => onIssue('absent') },
    { text: t('collector.unreachable'), onPress: () => onIssue('unreachable') },
    { text: t('common.cancel'), style: 'cancel' },
  ]);
  const contrast = isDark ? '#102414' : '#fff';

  return (
    <View onLayout={e => onHeight(Math.ceil(e.nativeEvent.layout.height))}
      style={[s.sheet, { backgroundColor: colors.card, maxHeight: height * 0.68, paddingBottom: bottomInset + 10 }]}>
      <ScrollView style={s.scroll} contentContainerStyle={s.details} showsVerticalScrollIndicator={false}>
        <View style={s.row}>
          <MaterialCommunityIcons name="map-marker-check" size={20} color={colors.primary} />
          <Text style={[s.kicker, s.flex, { color: colors.primary }]}>{t('collector.atPickup')}</Text>
          <Text style={[s.badge, { color: colors.primary, backgroundColor: colors.badgeBackground }]}>
            {t('collector.stopLabel')} {progress.current} / {progress.total}
          </Text>
        </View>
        <Text style={[s.address, { color: colors.text }]} selectable>{pickupAddress(job)}</Text>
        <View style={[s.row, s.person, { borderColor: colors.divider }]}>
          <UserAvatar uri={job.contributorAvatar} name={name} style={s.avatar}
            backgroundColor={colors.badgeBackground} textColor={colors.primary} />
          <View style={s.flex}>
            <Text style={[s.name, { color: colors.text }]} numberOfLines={2}>{name}</Text>
            <Text style={[s.materials, { color: colors.textSecondary }]}>
              {job.wasteType.join('  ·  ') || t('collector.noMaterials')}
            </Text>
          </View>
        </View>
        <View style={s.row}>
          {actions.map(action => (
            <TouchableOpacity key={action.icon} accessibilityRole="button" onPress={action.press}
              style={[s.action, { backgroundColor: colors.backgroundSecondary }]}>
              <Ionicons name={action.icon} size={19} color={colors.primary} />
              <Text style={[s.label, { color: colors.text }]}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {issue && (
          <View style={[s.row, s.note, { backgroundColor: colors.backgroundSecondary }]}>
            <View style={s.flex} accessibilityLiveRegion="polite">
              <Text style={[s.name, { color: colors.text }]}>{t('collector.' + issue)}</Text>
              <Text style={[s.materials, { color: colors.textSecondary }]}>{t('collector.localIssue')}</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" style={s.clear} onPress={() => onIssue()}>
              <Text style={[s.label, { color: colors.primary }]}>{t('collector.clearIssue')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      <View style={[s.row, s.footer]}>
        <TouchableOpacity style={s.report} accessibilityRole="button" onPress={report}>
          <Ionicons name="flag-outline" size={17} color={colors.textSecondary} />
          <Text style={[s.label, { color: colors.textSecondary }]}>{t('collector.problem')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.primary, { backgroundColor: colors.primary }]} accessibilityRole="button" onPress={onWeigh}>
          <MaterialCommunityIcons name="scale" size={21} color={contrast} />
          <Text style={[s.button, { color: contrast }]}>{t('collector.weigh')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 20,
    borderTopLeftRadius: 26, borderTopRightRadius: 26, elevation: 16, shadowOpacity: 0.16, shadowRadius: 12 },
  scroll: { flexGrow: 0 },
  details: { paddingTop: 18, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  kicker: { fontSize: 14, fontWeight: '700' },
  badge: { paddingHorizontal: 11, paddingVertical: 6, fontSize: 13, fontWeight: '700', borderRadius: 16 },
  address: { fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  person: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 12, marginBottom: 4 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  name: { fontSize: 16, fontWeight: '700' },
  materials: { fontSize: 13, marginTop: 3 },
  action: { alignItems: 'center', justifyContent: 'center', borderRadius: 14, flex: 1, gap: 4, padding: 9 },
  label: { fontSize: 13, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  note: { padding: 12, borderRadius: 14 },
  clear: { minHeight: 44, justifyContent: 'center' },
  footer: { marginTop: 14, gap: 12 },
  report: { flex: 2, minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  primary: { flex: 3, minHeight: 52, padding: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, borderRadius: 16 },
  button: { fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
});
