import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { FlatList, Image, Modal, Text, TouchableOpacity, View } from 'react-native';
import type { ThemeColors } from '../../constants/Colors';
import type { Job } from '../../types';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

interface ContributorListModalProps {
  visible: boolean;
  colors: ThemeColors;
  isDark: boolean;
  availableJobs: Job[];
  onClose: () => void;
  onSelectContributor: (job: Job) => void;
}

export default function ContributorListModal({
  visible,
  colors,
  isDark,
  availableJobs,
  onClose,
  onSelectContributor,
}: ContributorListModalProps) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.contributorModalOverlay}>
        <View style={[styles.contributorModalContent, { backgroundColor: isDark ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.contributorModalHeader}>
            <Text style={[styles.contributorModalTitle, { color: colors.text }]}>Available Contributors</Text>
            <Text style={[styles.contributorModalSubtitle, { color: colors.textSecondary }]}>
              {availableJobs.length} contributor{availableJobs.length !== 1 ? 's' : ''} found nearby
            </Text>
          </View>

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
            contentContainerStyle={styles.contributorListContent}
            renderItem={({ item, index }) => (
              <TouchableOpacity
                style={[styles.contributorItem, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC', borderColor: colors.border }]}
                onPress={() => onSelectContributor(item)}
                activeOpacity={0.7}
              >
                <View style={styles.contributorItemLeft}>
                  <Image
                    source={{ uri: item.contributorAvatar || "https://i.pravatar.cc/150?u=default" }}
                    style={styles.contributorAvatar}
                  />
                  <View style={styles.contributorInfo}>
                    <Text style={[styles.contributorName, { color: colors.text }]} numberOfLines={1}>
                      {item.contributorName}
                    </Text>
                    <Text style={[styles.contributorAddress, { color: colors.textSecondary }]} numberOfLines={1}>
                      {item.address}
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
                  <Text style={[styles.contributorIndex, { color: colors.textSecondary }]}>#{index + 1}</Text>
                  <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}
