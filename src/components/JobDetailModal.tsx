import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Alert, FlatList, Image, Linking, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLanguage } from "../contexts/LanguageContext";
import { useTheme } from "../contexts/ThemeContext";
import { useCollectorText } from '../hooks/collector/useCollectorText';
import { usePickupItems } from '../hooks/collector/usePickupItems';
import type { PickupItem } from '../services/collector/collectorJobsService';
import { collectorStyles as ui } from './collector/collectorStyles';

interface Job {
    id: string;
    address: string;
    distanceLabel: string;
    contributorName?: string;
    contributorAvatar?: string;
    phoneNumber?: string;
}

interface JobDetailModalProps {
    visible: boolean;
    job: Job | null;
    onClose: () => void;
    onProcess: (job: Job) => void;
    onReject: () => void;
}

export default function JobDetailModal({ visible, job, onClose, onProcess, onReject }: JobDetailModalProps) {
    const { colors } = useTheme();
    const { t } = useLanguage();
    const copy = useCollectorText();
    const { items, loading, failed, retry } = usePickupItems(visible ? job?.id : undefined);

    const renderItem = ({ item }: { item: PickupItem }) => (
        <View style={[styles.itemCard, { backgroundColor: colors.backgroundSecondary }]}>
            {item.image_uri && <Image
                source={{ uri: item.image_uri }}
                style={styles.itemImage}
                resizeMode="cover"
            />}
            <View style={styles.itemInfo}>
                <Text style={[styles.itemName, { color: colors.text }]}>{item.name}</Text>
                <Text style={[styles.itemMaterial, { color: colors.textSecondary }]}>{item.material}</Text>
                <View style={styles.badgeRow}>
                    <View style={[styles.badge, { backgroundColor: colors.warning + '20' }]}>
                        <Text style={[styles.badgeText, { color: colors.text }]}>{item.points} {copy('points')}</Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: colors.badgeBackground }]}>
                        <Text style={[styles.badgeText, { color: colors.primary }]}>🌱 {Number((Number(item.co2_saved) || 0).toFixed(2))}kg</Text>
                    </View>
                </View>
            </View>
        </View>
    );

    if (!job) return null;

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right', 'bottom']}>
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.headerContent}>
                        {job.contributorAvatar ? (
                            <Image source={{ uri: job.contributorAvatar }} style={styles.avatar} />
                        ) : (
                            <View style={[styles.avatarPlaceholder, { backgroundColor: colors.border }]}>
                                <Text style={[styles.avatarText, { color: colors.textSecondary }]}>{job.contributorName?.charAt(0) || 'C'}</Text>
                            </View>
                        )}
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{job.contributorName}</Text>
                            <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={3}>{job.address === 'Tap to view address' ? copy('address') : job.address}</Text>
                        </View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10 }}>
                        <TouchableOpacity
                            onPress={() => {
                                if (job.phoneNumber) {
                                    Linking.openURL(`tel:${job.phoneNumber}`).catch(() => Alert.alert(t('collector.call'), t('collector.dialError')));
                                } else {
                                    Alert.alert(t('collector.call'), t('collector.noPhone'));
                                }
                            }}
                            style={[styles.closeBtn, { backgroundColor: colors.primary + '15' }]}
                        >
                            <Ionicons name="call" size={20} color={colors.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={onClose}
                            style={styles.closeBtn}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                            <Ionicons name="close" size={24} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Content */}
                {loading ? (
                    <View style={styles.center}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <>
                        <View style={styles.statsRow}>
                            <Text style={[styles.statText, { color: colors.text }]}>{copy('itemCount', { n: items.length })}</Text>
                            <Text style={[styles.statText, { color: colors.text }]}>•</Text>
                            <Text style={[styles.statText, { color: colors.text }]}>{job.distanceLabel}</Text>
                        </View>

                        <FlatList
                            data={items}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={renderItem}
                            contentContainerStyle={styles.listContent}
                            ListEmptyComponent={
                                <View style={styles.emptyState}>
                                    <Text style={{ color: colors.textSecondary }}>{failed ? copy('itemsError') : t('collector.noMaterials')}</Text>
                                    {failed && <TouchableOpacity onPress={retry} style={ui.action}>
                                        <Text style={[ui.label, { color: colors.primary }]}>{copy('retry')}</Text>
                                    </TouchableOpacity>}
                                </View>
                            }
                        />

                        {/* Actions */}
                        <View style={[styles.footer, { borderTopColor: colors.divider }]}>
                            <TouchableOpacity style={[styles.rejectBtn, { backgroundColor: colors.backgroundSecondary }]} onPress={onReject}>
                                <Text style={[styles.rejectText, { color: colors.error }]}>{t('actions.decline')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.processBtn, { backgroundColor: colors.primary }]}
                                onPress={() => onProcess(job)}
                            >
                                <Text style={[styles.processText, { color: colors.textInverse }]}>{copy('addStop')}</Text>
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 },
    headerContent: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 },
    avatar: { width: 50, height: 50, borderRadius: 25, marginRight: 15 },
    avatarPlaceholder: { width: 50, height: 50, borderRadius: 25, marginRight: 15, justifyContent: 'center', alignItems: 'center' },
    avatarText: { fontSize: 20, fontWeight: 'bold' },
    title: { fontSize: 18, fontWeight: 'bold' },
    subtitle: { fontSize: 13, marginTop: 2 },
    closeBtn: { padding: 8, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.05)' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    statsRow: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 10, gap: 10 },
    statText: { fontSize: 16, fontWeight: '500' },
    listContent: { padding: 20 },
    itemCard: { flexDirection: 'row', padding: 10, borderRadius: 12, marginBottom: 15, alignItems: 'center' },
    itemImage: { width: 70, height: 70, borderRadius: 8 },
    itemInfo: { flex: 1, marginLeft: 15 },
    itemName: { fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
    itemMaterial: { fontSize: 14, marginBottom: 6 },
    badgeRow: { flexWrap: 'wrap', flexDirection: 'row', gap: 8 },
    badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
    badgeText: { fontSize: 12, fontWeight: 'bold' },
    emptyState: { padding: 40, alignItems: 'center' },
    footer: { padding: 20, flexDirection: 'row', gap: 15, borderTopWidth: 1 },
    rejectBtn: { ...ui.action, flex: 1 },
    rejectText: ui.label,
    processBtn: { ...ui.action, flex: 2 },
    processText: ui.label,
});
