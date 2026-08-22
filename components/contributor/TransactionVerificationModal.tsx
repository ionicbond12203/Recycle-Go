import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';

import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import type { ContributorTransaction } from '../../types/contributor';
import { CONTRIBUTOR_THEME, contributorPageStyles as styles } from './contributorPageStyles';

interface TransactionVerificationModalProps {
  isSubmitting: boolean;
  onConfirm: () => void;
  onDecline: () => void;
  transaction: ContributorTransaction | null;
}

export default function TransactionVerificationModal({
  isSubmitting,
  onConfirm,
  onDecline,
  transaction,
}: TransactionVerificationModalProps) {
  const { t } = useLanguage();
  const { isDark } = useTheme();
  const theme = isDark ? CONTRIBUTOR_THEME.dark : CONTRIBUTOR_THEME.light;

  return (
    <Modal visible={!!transaction} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={[styles.successCard, { backgroundColor: theme.card }]}>
          <View style={{
            backgroundColor: isDark ? '#1a331a' : '#E8F5E9',
            padding: 20,
            borderRadius: 50,
            marginBottom: 20,
          }}>
            <Text style={{ fontSize: 40 }}>⚖️</Text>
          </View>
          <Text style={[styles.successTitle, { color: theme.text }]}>{t('actions.verifyCollection')}</Text>
          <Text style={{ textAlign: 'center', color: theme.textSecondary, marginTop: 10, fontSize: 16 }}>
            {t('messages.collectorWeighed')}
          </Text>
          <Text style={{ fontSize: 48, fontWeight: 'bold', color: theme.primary, marginVertical: 20 }}>
            {transaction?.weight_kg} <Text style={{ fontSize: 24, color: '#666' }}>kg</Text>
          </Text>

          <TouchableOpacity
            style={[
              styles.primaryButton,
              { width: '100%', backgroundColor: theme.primary, opacity: isSubmitting ? 0.6 : 1 },
            ]}
            onPress={onConfirm}
            disabled={isSubmitting}
          >
            <Text style={styles.primaryButtonText}>{t('actions.confirmCollectPoints')}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onDecline}
            style={{ marginTop: 15, padding: 10, opacity: isSubmitting ? 0.6 : 1 }}
            disabled={isSubmitting}
          >
            <Text style={{ color: 'red', fontWeight: '600' }}>{t('actions.incorrectWeight')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
