import { useCollectorText } from '../../hooks/collector/useCollectorText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { FlatList, Modal, Pressable, Text, TouchableOpacity, View } from 'react-native';
import type { ThemeColors } from '../../constants/Colors';
import type { Job } from '../../types';
import UserAvatar from '../UserAvatar';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

interface ContributorListModalProps {
  visible: boolean;
  colors: ThemeColors;
  isDark: boolean;
  availableJobs: Job[];
  activeQueue: Job[];
  onClose: () => void;
  onDone: () => void;
  onSelectContributor: (job: Job) => void;
  onToggleQueue: (job: Job) => void;
  onAddAll: () => void;
}

export default function ContributorListModal({
  visible,
  colors,
  isDark,
  availableJobs,
  activeQueue,
  onClose,
  onDone,
  onSelectContributor,
  onToggleQueue,
  onAddAll,
}: ContributorListModalProps) {
  const copy = useCollectorText();
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = React.useState(false);
  const queuedIds = new Set(activeQueue.map((job) => job.id));
  const unqueuedCount = availableJobs.filter((job) => !queuedIds.has(job.id)).length;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.contributorModalOverlay}>
        {/* Tapping the visible map area closes the list; results stay on the map. */}
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={copy('closeList')} />
        <View style={[styles.contributorModalContent, { maxHeight: expanded ? '88%' : '55%', backgroundColor: colors.card, paddingBottom: insets.bottom }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={[styles.contributorModalHeader, { paddingRight: 58 }]}>
            <Ionicons style={{ alignSelf: 'center' }} name={expanded ? 'chevron-down' : 'chevron-up'} color={colors.textSecondary} size={18} />
            <Text style={[styles.contributorModalTitle, { color: colors.text }]}>{copy('available')}</Text>
            <Text style={[styles.contributorModalSubtitle, { color: colors.textSecondary }]}>
              {copy('found', { n: availableJobs.length })}
              {queuedIds.size > 0 ? ' · ' + copy('inRoute', { n: queuedIds.size }) : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.contributorModalClose}
            onPress={onClose}
          >
            <Ionicons name="close" size={24} color={colors.textSecondary} />
          </TouchableOpacity>

          <FlatList
            data={availableJobs}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            style={{ flexShrink: 1 }}
            contentContainerStyle={[styles.contributorListContent, { paddingBottom: 8 }]}
            renderItem={({ item }) => {
              const isQueued = queuedIds.has(item.id);
              return (
                <TouchableOpacity
                  style={[
                    styles.contributorItem,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC', borderColor: isQueued ? colors.primary : colors.border },
                  ]}
                  onPress={() => onSelectContributor(item)}
                  activeOpacity={0.7}
                >
                  <View style={styles.contributorItemLeft}>
                    <UserAvatar uri={item.contributorAvatar} name={item.contributorName} style={styles.contributorAvatar} />
                    <View style={styles.contributorInfo}>
                      <Text style={[styles.contributorName, { color: colors.text }]} numberOfLines={1}>
                        {item.contributorName}
                      </Text>
                      <Text style={[styles.contributorAddress, { color: colors.textSecondary }]} numberOfLines={2}>
                        {item.address === 'Tap to view address' ? copy('address') : item.address}
                      </Text>
                      <View style={styles.contributorTags}>
                        <View style={[styles.distanceTag, { backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#DCFCE7' }]}>
                          <MaterialCommunityIcons name="map-marker" size={12} color={colors.primary} />
                          <Text style={[styles.distanceTagText, { color: colors.primary }]}>{item.distanceLabel}</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                  <View style={styles.contributorItemRight}>
                    <Text style={[styles.contributorIndex, { color: colors.textSecondary }]}>{isQueued ? '#' + (activeQueue.findIndex(job => job.id === item.id) + 1) : ''}</Text>
                    <TouchableOpacity
                      onPress={() => onToggleQueue(item)}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityLabel={isQueued ? copy('removeStop') : copy('addStop')}
                    >
                      <Ionicons
                        name={isQueued ? 'checkmark-circle' : 'add-circle-outline'}
                        size={30}
                        color={colors.primary}
                      />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            }}
          />

          <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 20, marginTop: 8, marginBottom: 20 }}>
            {unqueuedCount > 0 && (
              <TouchableOpacity
                onPress={onAddAll}
                style={{ flex: 2, paddingVertical: 14, borderRadius: 14, alignItems: 'center',
                  borderWidth: 1, borderColor: colors.primary, backgroundColor: queuedIds.size ? colors.card : colors.primary }}
              >
                <Text style={{ color: queuedIds.size ? colors.primary : colors.textInverse, textAlign: 'center', fontWeight: '800', fontSize: 15 }}>
                  {copy('addAll', { n: unqueuedCount })}
                </Text>
              </TouchableOpacity>
            )}
            {queuedIds.size > 0 && (
              <TouchableOpacity onPress={onDone}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: colors.primary }}>
                <Text style={{ color: colors.textInverse, textAlign: 'center', fontWeight: '800', fontSize: 15 }}>{copy('done')}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
