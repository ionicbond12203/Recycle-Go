import { useTheme } from '../../contexts/ThemeContext';
import type { ThemeColors } from '../../constants/Colors';
import { useCollectorText } from '../../hooks/collector/useCollectorText';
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
    const copy = useCollectorText();
    const { colors } = useTheme();
    const styles = React.useMemo(() => createStyles(colors), [colors]);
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
            { label: copy('distance'), green: `${(distance / 1000).toFixed(2)} km`, standard: `${(standardDistance / 1000).toFixed(2)} km` },
            { label: copy('ascent'), green: `${elevationGain.toFixed(0)} m`, standard: `${standardElevationGain.toFixed(0)} m` },
            { label: copy('score'), green: energyScore.toFixed(0), standard: standardEnergy.toFixed(0) },
        ]
        : [];

    const uphillDiff = hasBaseline ? standardElevationGain - elevationGain : 0;
    const energySaving = hasBaseline ? percentLower(standardEnergy, energyScore) : 0;
    const distanceSaving = hasBaseline ? percentLower(standardDistance, distance) : 0;

    return (
        <Modal visible={visible} onRequestClose={onClose} transparent animationType="fade">
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <View style={styles.header}>
                        <MaterialCommunityIcons name="flask" size={24} color="#7C4DFF" />
                        <Text style={styles.title}>{copy('research')}</Text>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <Ionicons name="close" size={24} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView style={styles.content}>
                        <Text style={styles.intro}>
                            {copy('description')}
                        </Text>

                        <View style={styles.formulaBox}>
                            <Text style={styles.formulaLabel}>{copy('function')}</Text>
                            <Text style={styles.formula}>
                                E = (D × C<Text style={styles.sub}>r</Text>) + (ΔH × P<Text style={styles.sub}>elevation</Text>) + (T × P<Text style={styles.sub}>idle</Text>)
                            </Text>
                            <View style={styles.legend}>
                                <Text style={styles.legendItem}>• <Text style={{ fontWeight: 'bold' }}>D</Text> · {copy('road')}, C<Text style={styles.subSmall}>r</Text> = 1.0</Text>
                                <Text style={styles.legendItem}>• <Text style={{ fontWeight: 'bold' }}>ΔH</Text> · {copy('uphill')}, P<Text style={styles.subSmall}>elevation</Text> = 25.0</Text>
                                <Text style={styles.legendItem}>• <Text style={{ fontWeight: 'bold' }}>T</Text> · {copy('duration')}, P<Text style={styles.subSmall}>idle</Text> = 0.5</Text>
                            </View>
                            <Text style={styles.formulaNote}>
                                {copy('note')}
                            </Text>
                        </View>

                        <Text style={styles.sectionTitle}>{copy('results')}</Text>

                        {hasBaseline ? (
                            <>
                                <View style={styles.table}>
                                    <View style={[styles.tableRow, styles.tableHeaderRow]}>
                                        <Text style={[styles.tableCell, styles.tableHeader, styles.tableLabelCell]} />
                                        <Text style={[styles.tableCell, styles.tableHeader, { color: colors.primary }]}>{copy('ecoShort')}</Text>
                                        <Text style={[styles.tableCell, styles.tableHeader]}>{copy('standard')}</Text>
                                    </View>
                                    {rows.map((row) => (
                                        <View key={row.label} style={styles.tableRow}>
                                            <Text style={[styles.tableCell, styles.tableLabelCell]}>{row.label}</Text>
                                            <Text style={[styles.tableCell, styles.tableValue, { color: colors.primary }]}>{row.green}</Text>
                                            <Text style={[styles.tableCell, styles.tableValue]}>{row.standard}</Text>
                                        </View>
                                    ))}
                                </View>

                                <View style={styles.resultBox}>
                                    <MaterialCommunityIcons name="leaf" size={32} color="#fff" />
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.resultTitle}>{copy('compare')}</Text>
                                        <Text style={styles.resultText}>
                                            {copy('lower', { n: energySaving.toFixed(1) })}
                                        </Text>
                                        <Text style={styles.resultText}>
                                            {uphillDiff >= 0
                                                ? copy('lessUp', { n: uphillDiff.toFixed(0) })
                                                : copy('moreUp', { n: Math.abs(uphillDiff).toFixed(0) })}
                                        </Text>
                                        <Text style={styles.resultText}>
                                            {distanceSaving >= 0
                                                ? copy('shorter', { n: distanceSaving.toFixed(1) })
                                                : copy('longer', { n: Math.abs(distanceSaving).toFixed(1) })}
                                        </Text>
                                    </View>
                                </View>
                            </>
                        ) : (
                            <View style={[styles.resultBox, styles.baselineBox]}>
                                <MaterialCommunityIcons name="road-variant" size={32} color="#fff" />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.resultTitle}>{copy('baseline')}</Text>
                                    <Text style={styles.resultText}>
                                        {copy('distance')} {(distance / 1000).toFixed(2)} km · {copy('ascent')} {elevationGain.toFixed(0)} m
                                    </Text>
                                    <Text style={styles.resultText}>{copy('enableEco')}</Text>
                                </View>
                            </View>
                        )}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    card: { width: '100%', backgroundColor: colors.card, borderRadius: 24, maxHeight: '90%', overflow: 'hidden' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.backgroundSecondary },
    title: { flex: 1, fontSize: 17, fontWeight: '900', marginLeft: 10, color: colors.text, letterSpacing: -0.5 },
    closeBtn: { padding: 4 },
    content: { paddingHorizontal: 20, paddingTop: 16 },
    intro: { fontSize: 13, color: colors.textSecondary, lineHeight: 18, marginBottom: 14 },
    formulaBox: { backgroundColor: colors.backgroundSecondary, padding: 12, borderRadius: 14, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
    formulaLabel: { fontSize: 10, fontWeight: '900', color: colors.textSecondary, letterSpacing: 1, marginBottom: 6 },
    formula: { fontSize: 15, fontWeight: 'bold', color: colors.text, fontStyle: 'italic', textAlign: 'center', marginBottom: 8 },
    sub: { fontSize: 10, lineHeight: 16 },
    subSmall: { fontSize: 8 },
    legend: { gap: 2 },
    legendItem: { fontSize: 11, color: colors.textSecondary },
    formulaNote: { fontSize: 10, color: colors.textSecondary, marginTop: 6, fontStyle: 'italic' },
    sectionTitle: { fontSize: 11, fontWeight: '900', color: colors.textSecondary, marginBottom: 8, letterSpacing: 1 },
    table: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, marginBottom: 12, overflow: 'hidden' },
    tableRow: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border },
    tableHeaderRow: { borderTopWidth: 0, backgroundColor: colors.backgroundSecondary },
    tableCell: { flex: 1, paddingVertical: 7, paddingHorizontal: 10, fontSize: 13, color: colors.text, textAlign: 'right' },
    tableLabelCell: { flex: 1.2, textAlign: 'left', color: colors.textSecondary, fontWeight: '600' },
    tableHeader: { fontSize: 10, fontWeight: '900', color: colors.textSecondary, letterSpacing: 0.5 },
    tableValue: { fontWeight: '800' },
    resultBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#38761D', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, gap: 14, marginBottom: 20 },
    baselineBox: { backgroundColor: '#475569' },
    resultTitle: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
    resultText: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 1 },
});
