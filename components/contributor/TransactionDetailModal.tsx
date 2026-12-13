import React, { useEffect, useState } from "react";
import { FlatList, Image, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTheme } from "../../contexts/ThemeContext";
import { supabase } from "../../lib/supabase";
import type { ContributorScannedItemRecord, ContributorTransaction } from "../../types/contributor";

interface TransactionDetailModalProps {
    visible: boolean;
    transaction: ContributorTransaction | null;
    onClose: () => void;
}

export default function TransactionDetailModal({ visible, transaction, onClose }: TransactionDetailModalProps) {
    if (!visible || !transaction) return null;
    return <TransactionDetails key={transaction.id} transactionId={transaction.id} onClose={onClose} />;
}

function TransactionDetails({ transactionId, onClose }: { transactionId: string; onClose: () => void }) {
    const { t } = useLanguage();
    const { colors } = useTheme();
    const [items, setItems] = useState<ContributorScannedItemRecord[] | null>(null);

    useEffect(() => {
        let active = true;
        const fetchItems = async () => {
            try {
                const { data, error } = await supabase
                    .from('scanned_items')
                    .select('id, image_uri, material, name, points')
                    .eq('transaction_id', transactionId);
                if (error) throw error;
                if (active) setItems(data ?? []);
            } catch (error) {
                console.error('Failed to fetch transaction items:', error);
                if (active) setItems([]);
            }
        };
        void fetchItems();
        return () => { active = false; };
    }, [transactionId]);

    return (
        <Modal visible transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.modalOverlay}>
                <View style={[styles.detailCard, { backgroundColor: colors.card }]}>
                    <Text style={[styles.detailTitle, { color: colors.text }]}>{t('home.itemsRecycled')}</Text>
                    {items === null ? (
                        <Text style={{ color: colors.textSecondary }}>Loading...</Text>
                    ) : (
                        <FlatList
                            data={items}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({ item }) => (
                                <View style={[styles.detailItem, { borderBottomColor: colors.divider }]}>
                                    <Image source={{ uri: item.image_uri }} style={styles.detailImage} />
                                    <View>
                                        <Text style={[styles.detailName, { color: colors.text }]}>{item.name}</Text>
                                        <Text style={[styles.detailSub, { color: colors.textSecondary }]}>{item.material} • {item.points} pts</Text>
                                    </View>
                                </View>
                            )}
                            ListEmptyComponent={
                                <Text style={{ textAlign: 'center', color: colors.textTertiary, marginTop: 20 }}>
                                    No items found for this collection.
                                </Text>
                            }
                        />
                    )}
                    <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                        <Text style={[styles.closeText, { color: colors.primary }]}>{t('home.close')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    detailCard: { width: '85%', height: '60%', borderRadius: 20, padding: 20 },
    detailTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 15 },
    detailItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 15, paddingBottom: 10, borderBottomWidth: 1 },
    detailImage: { width: 50, height: 50, borderRadius: 10, marginRight: 15, backgroundColor: '#eee' },
    detailName: { fontSize: 16, fontWeight: '600' },
    detailSub: { fontSize: 14 },
    closeButton: { marginTop: 10, alignSelf: 'center', padding: 10 },
    closeText: { fontWeight: 'bold', fontSize: 16 }
});
