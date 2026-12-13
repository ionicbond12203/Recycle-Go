import { collectorStyles as ui } from './collectorStyles';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import { reviewWeight, type WeightPhase } from '../../domain/collector/weightReview';
import type { Job } from '../../types';
import { pickupAddress, pickupName } from '../../domain/collector/pickupRoute';

interface WeightVerificationModalProps {
  visible: boolean;
  job: Job;
  progress: { current: number; total: number };
  onClose: () => void;
  actualWeight: string;
  onWeightChange: (weight: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  phase: WeightPhase;
  waitingForConfirmation: boolean;
}

export default function WeightVerificationModal({
  visible, job, progress, onClose, actualWeight, onWeightChange, onSubmit, onCancel,
  phase, waitingForConfirmation: waiting,
}: WeightVerificationModalProps) {
  const { t } = useLanguage();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const preview = reviewWeight(actualWeight, job.id);
  const busy = phase === 'submitting' || phase === 'cancelling';
  const canClose = !busy && !waiting;
  // A physical keyboard can add a floating toolbar without resizing the window.
  const inputInset = Platform.OS === 'android' && focused && canClose ? s.inputInset : undefined;
  const previewOnly = preview.previewOnly && !waiting;
  const invalid = !!actualWeight.trim() && preview.weight === null;
  const disabled = busy || (!previewOnly && !waiting && preview.weight === null);
  const failure = ['submitFailed', 'cancelFailed', 'rejected', 'setupRequired'].includes(phase);
  const name = pickupName(job, t('collector.pickupName'));
  const errorColor = isDark ? '#FFABA5' : colors.error;
  const status = phase === 'waiting' ? 'waitingConfirmation' : phase;
  const submitLabel = phase === 'submitFailed' ? 'retrySend' : 'sendWeight';
  const cancelLabel = phase === 'cancelFailed' ? 'retryCancel' : 'cancelRequest';
  const action = busy ? phase : waiting ? cancelLabel : submitLabel;
  const foreground = waiting ? errorColor : colors.textInverse;

  const handleAction = () => {
    Keyboard.dismiss();
    if (previewOnly) onClose();
    else if (waiting) onCancel();
    else onSubmit();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={canClose ? onClose : Keyboard.dismiss}>
      <KeyboardAvoidingView style={[s.overlay, { paddingTop: insets.top + 8 }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[s.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + 12 }]}>
          <View style={[s.header, inputInset]}>
            <Text style={[s.title, { color: colors.text }]}>{t('collector.verifyCollection')}</Text>
            {canClose && (
              <TouchableOpacity style={[s.close, { backgroundColor: colors.backgroundSecondary }]}
                accessibilityLabel={t('common.close')} accessibilityRole="button" hitSlop={6} onPress={onClose}>
                <Ionicons name="close" color={colors.text} size={21} />
              </TouchableOpacity>
            )}
          </View>
          <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={s.body}>
            <View style={inputInset}>
              <Text style={[s.identity, { color: colors.primary }]} numberOfLines={2}>
                {t('collector.stopLabel')} {progress.current} / {progress.total}  ·  {name}
              </Text>
              <Text style={[s.address, { color: colors.textSecondary }]} selectable>{pickupAddress(job)}</Text>
            </View>
            <View>
              <Text style={[s.caption, inputInset, { color: colors.textSecondary }]}>
                {t(waiting ? 'collector.weightReceived' : 'collector.enterWeight')}
              </Text>
              <View style={[s.field, { borderColor: invalid ? errorColor : colors.primary,
                backgroundColor: colors.backgroundSecondary }]}>
                <MaterialCommunityIcons name="scale" size={25} color={colors.primary} />
                <TextInput style={[s.input, { color: colors.text }]} value={actualWeight}
                  onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                  accessibilityLabel={t('collector.enterWeight') + ' (kg)'} editable={canClose}
                  onChangeText={onWeightChange} keyboardType="decimal-pad" placeholder="0.0"
                  placeholderTextColor={colors.textTertiary} returnKeyType="done" />
                <Text style={[s.unit, { color: colors.textSecondary }]}>kg</Text>
              </View>
            </View>
            <View style={[s.totals, { backgroundColor: colors.backgroundSecondary }]}>
              <View style={s.metric}>
                <Text style={[s.caption, { color: colors.textSecondary }]}>{t('collector.commission')}</Text>
                <Text style={[s.value, { color: colors.text }]}>{preview.commission ? 'RM ' + preview.commission : '—'}</Text>
              </View>
              <View style={[s.metric, s.right, { borderColor: colors.border }]}>
                <Text style={[s.caption, { color: colors.textSecondary }]}>{t('collector.impact')}</Text>
                <Text style={[s.value, { color: colors.primary }]}>{preview.co2 ? preview.co2 + ' kg' : '—'}</Text>
              </View>
            </View>
            {(invalid || previewOnly || (phase !== 'editing' && !busy)) && (
              <View style={s.notice} accessibilityLiveRegion="polite">
                <Ionicons name={waiting && !failure ? 'time-outline' : 'information-circle-outline'}
                  size={19} color={failure || invalid ? errorColor : colors.primary} />
                <Text style={[s.explain, { color: failure || invalid ? errorColor : colors.textSecondary }]}>
                  {t('collector.' + (invalid ? 'invalidKg' : previewOnly ? 'previewOnly' : status))}
                </Text>
              </View>
            )}
          </ScrollView>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled, busy }}
            style={[s.primary, { backgroundColor: waiting ? colors.backgroundSecondary : colors.primary,
              opacity: disabled && !busy ? 0.5 : 1 }]} disabled={disabled} onPress={handleAction}>
            {busy && <ActivityIndicator size="small" color={foreground} />}
            <Text style={[s.label, { color: foreground }]}>
              {previewOnly ? t('common.close') : t('collector.' + action)}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 540, maxHeight: '100%', borderTopLeftRadius: 26, borderTopRightRadius: 26,
    paddingHorizontal: 20, paddingTop: 14 },
  scroll: { flexGrow: 0 },
  inputInset: { paddingLeft: 52 },
  body: { gap: 14, paddingTop: 6, paddingBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: 8 },
  title: { flex: 1, fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  identity: { fontSize: 15, fontWeight: '700' },
  address: { fontSize: 14, marginTop: 3 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16,
    borderRadius: 16, borderWidth: 1.5, marginTop: 6 },
  input: { flex: 1, minHeight: 62, fontSize: 32, fontWeight: '700', paddingVertical: 5, textAlign: 'center' },
  unit: { fontSize: 19, fontWeight: '600' },
  totals: { flexDirection: 'row', paddingVertical: 14, borderRadius: 16 },
  metric: { flex: 1, paddingHorizontal: 14, justifyContent: 'space-between', gap: 5 },
  right: { borderLeftWidth: 1 },
  caption: { fontSize: 13, fontWeight: '500' },
  value: { fontSize: 19, fontWeight: '700', fontVariant: ['tabular-nums'] },
  notice: ui.notice,
  explain: { flex: 1, fontSize: 14, lineHeight: 19 },
  primary: { ...ui.action, marginTop: 3 },
  label: ui.label,
});
