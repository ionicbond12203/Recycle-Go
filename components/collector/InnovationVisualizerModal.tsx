import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { RouteMetrics } from '../../lib/algorithms';

interface InnovationVisualizerProps {
    visible: boolean;
    onClose: () => void;
    routeMetrics: RouteMetrics | null;
}

const percentLower = (baseline: number, value: number) =>
    baseline > 0 ? ((baseline - value) / baseline) * 100 : 0;

/**
 * **Algorithm Research View**
 *
 * Shows the Green Mode energy cost function (paper eq. 1) and compares the current route
 * against the Standard (distance-only) route computed from the same Distance Matrix and
 * Elevation data. Every number comes from the route solver; nothing is estimated here.
 */
export default function InnovationVisualizerModal({ visible, onClose, routeMetrics }: InnovationVisualizerProps) {
    if (!visible || !routeMetrics) return null;

    const {
        mode,
        distance,
        elevationGain,
        energyScore,
        standardDistance,
        standardElevationGain,
        standardEnergy,
    } = routeMetrics;
    const hasBaseline = mode === 'green'
        && standardDistance != null
        && standardElevationGain != null
        && standardEnergy != null;

    const rows = hasBaseline
        ? [
            { label: 'Distance', green: `${(distance / 1000).toFixed(2)} km`, standard: `${(standardDistance / 1000).toFixed(2)} km` },
            { label: 'Uphill gain', green: `${elevationGain.toFixed(0)} m`, standard: `${standardElevationGain.toFixed(0)} m` },
            { label: 'Energy score', green: energyScore.toFixed(0), standard: standardEnergy.toFixed(0) },
        ]
        : [];

    const uphillDiff = hasBaseline ? standardElevationGain - elevationGain : 0;
    const energySaving = hasBaseline ? percentLower(standardEnergy, energyScore) : 0;
    const distanceSaving = hasBaseline ? percentLower(standardDistance, distance) : 0;

    return (
        <Modal visible={visible} transparent animationType="fade">
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <View style={styles.header}>
                        <MaterialCommunityIcons name="flask" size={24} color="#7C4DFF" />
                        <Text style={styles.title}>Algorithm Research View</Text>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <Ionicons name="close" size={24} color="#333" />
                        </TouchableOpacity>
                    </View>

                    <ScrollView style={styles.content}>
                        <Text style={styles.intro}>
                            <Text style={{ fontWeight: 'bold', color: '#38761D' }}>Green Mode</Text> scores each collection sequence by road
                            distance, uphill elevation between stops and travel time.
                        </Text>

                        <View style={styles.formulaBox}>
                            <Text style={styles.formulaLabel}>ENERGY COST FUNCTION</Text>
                            <Text style={styles.formula}>
                                E = (D × C<Text style={styles.sub}>r</Text>) + (ΔH × P<Text style={styles.sub}>elevation</Text>) + (T × P<Text style={styles.sub}>idle</Text>)
                            </Text>
                            <View style={styles.legend}>
                                <Text style={styles.legendItem}>• <Text style={{ fontWeight: 'bold' }}>D</Text>: road distance (m), C<Text style={styles.subSmall}>r</Text> = 1.0</Text>
                                <Text style={styles.legendItem}>• <Text style={{ fontWeight: 'bold' }}>ΔH</Text>: uphill elevation difference (m), P<Text style={styles.subSmall}>elevation</Text> = 25.0</Text>
                                <Text style={styles.legendItem}>• <Text style={{ fontWeight: 'bold' }}>T</Text>: travel duration (s), P<Text style={styles.subSmall}>idle</Text> = 0.5</Text>
                            </View>
                            <Text style={styles.formulaNote}>
                                Heuristic weights: E is a relative routing score, not measured fuel or energy use.
                            </Text>
                        </View>

                        <Text style={styles.sectionTitle}>LIVE COMPUTATION RESULT</Text>

                        {hasBaseline ? (
                            <>
                                <View style={styles.table}>
                                    <View style={[styles.tableRow, styles.tableHeaderRow]}>
                                        <Text style={[styles.tableCell, styles.tableHeader, styles.tableLabelCell]} />
                                        <Text style={[styles.tableCell, styles.tableHeader, { color: '#38761D' }]}>GREEN</Text>
                                        <Text style={[styles.tableCell, styles.tableHeader]}>STANDARD</Text>
                                    </View>
                                    {rows.map((row) => (
                                        <View key={row.label} style={styles.tableRow}>
                                            <Text style={[styles.tableCell, styles.tableLabelCell]}>{row.label}</Text>
                                            <Text style={[styles.tableCell, styles.tableValue, { color: '#38761D' }]}>{row.green}</Text>
                                            <Text style={[styles.tableCell, styles.tableValue]}>{row.standard}</Text>
                                        </View>
                                    ))}
                                </View>

                                <View style={styles.resultBox}>
                                    <MaterialCommunityIcons name="leaf" size={32} color="#fff" />
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.resultTitle}>Green vs Standard</Text>
                                        <Text style={styles.resultText}>
                                            Energy score: <Text style={styles.resultEmphasis}>{energySaving.toFixed(1)}% lower</Text>
                                        </Text>
                                        <Text style={styles.resultText}>
                                            {uphillDiff >= 0
                                                ? `Uphill: ${uphillDiff.toFixed(0)} m less`
                                                : `Uphill: ${Math.abs(uphillDiff).toFixed(0)} m more`}
                                        </Text>
                                        <Text style={styles.resultText}>
                                            {distanceSaving >= 0
                                                ? `Distance: ${distanceSaving.toFixed(1)}% shorter`
                                                : `Distance: ${Math.abs(distanceSaving).toFixed(1)}% longer`}
                                        </Text>
                                    </View>
                                </View>
                            </>
                        ) : (
                            <View style={[styles.resultBox, styles.baselineBox]}>
                                <MaterialCommunityIcons name="road-variant" size={32} color="#fff" />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.resultTitle}>Standard Mode (baseline)</Text>
                                    <Text style={styles.resultText}>
                                        Distance {(distance / 1000).toFixed(2)} km · Uphill {elevationGain.toFixed(0)} m
                                    </Text>
                                    <Text style={styles.resultText}>Select Green Mode to compare against this route.</Text>
                                </View>
                            </View>
                        )}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    card: { width: '100%', backgroundColor: '#fff', borderRadius: 24, maxHeight: '90%', overflow: 'hidden' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#eee', backgroundColor: '#F8FAFC' },
    title: { flex: 1, fontSize: 17, fontWeight: '900', marginLeft: 10, color: '#1E293B', letterSpacing: -0.5 },
    closeBtn: { padding: 4 },
    content: { paddingHorizontal: 20, paddingTop: 16 },
    intro: { fontSize: 13, color: '#64748B', lineHeight: 18, marginBottom: 14 },
    formulaBox: { backgroundColor: '#F1F5F9', padding: 12, borderRadius: 14, marginBottom: 16, borderWidth: 1, borderColor: '#E2E8F0' },
    formulaLabel: { fontSize: 10, fontWeight: '900', color: '#94A3B8', letterSpacing: 1, marginBottom: 6 },
    formula: { fontSize: 15, fontWeight: 'bold', color: '#334155', fontStyle: 'italic', textAlign: 'center', marginBottom: 8 },
    sub: { fontSize: 10, lineHeight: 16 },
    subSmall: { fontSize: 8 },
    legend: { gap: 2 },
    legendItem: { fontSize: 11, color: '#64748B' },
    formulaNote: { fontSize: 10, color: '#94A3B8', marginTop: 6, fontStyle: 'italic' },
    sectionTitle: { fontSize: 11, fontWeight: '900', color: '#94A3B8', marginBottom: 8, letterSpacing: 1 },
    table: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, marginBottom: 12, overflow: 'hidden' },
    tableRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#EEF2F6' },
    tableHeaderRow: { borderTopWidth: 0, backgroundColor: '#F8FAFC' },
    tableCell: { flex: 1, paddingVertical: 7, paddingHorizontal: 10, fontSize: 13, color: '#334155', textAlign: 'right' },
    tableLabelCell: { flex: 1.2, textAlign: 'left', color: '#64748B', fontWeight: '600' },
    tableHeader: { fontSize: 10, fontWeight: '900', color: '#64748B', letterSpacing: 0.5 },
    tableValue: { fontWeight: '800' },
    resultBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#38761D', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, gap: 14, marginBottom: 20 },
    baselineBox: { backgroundColor: '#475569' },
    resultTitle: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
    resultText: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 1 },
    resultEmphasis: { fontWeight: 'bold', color: '#AAFFAA' },
});
