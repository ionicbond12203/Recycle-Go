import { useLanguage } from '../../contexts/LanguageContext';
import { useCollectorText } from '../../hooks/collector/useCollectorText';
import { collectorStyles as ui } from '../../components/collector/collectorStyles';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import LinearGradient from "react-native-linear-gradient";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { GameMechanics } from "../../constants/GameMechanics";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { supabase } from "../../lib/supabase";
import { Transaction } from "../../types";

export default function EarningsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const { language } = useLanguage();
  const copy = useCollectorText();
  const insets = useSafeAreaInsets();
  const [totalWeight, setTotalWeight] = useState(0);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const currentTheme = {
    background: colors.backgroundSecondary, headerBg: colors.card, cardBg: colors.card,
    textPrimary: colors.text, textSecondary: colors.textSecondary, border: colors.border,
    accent: colors.primary, iconBg: colors.badgeBackground,
    cardGradient: isDark ? ['#81E6AE', '#66BB6A'] : ['#087956', '#064E3B'],
    cardText: colors.textInverse, cardLabel: colors.textInverse,
    glowColor: colors.primary, glowOpacity: 0.12,
  };

  React.useEffect(() => {
    if (!user) return;

    const fetchBalance = async () => {
      const { data } = await supabase.from('collectors').select('total_weight').eq('id', user.id).single();
      if (data) {
        setTotalWeight(Number(data.total_weight || 0));
      }
    };

    const fetchHistory = async () => {
      // Receipts have no contributor FK. A later pickup can also have a different address.
      const { data, error } = await supabase.from('transactions')
        .select('*')
        .eq('collector_id', user.id)
        .eq('status', 'confirmed')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        console.warn('Unable to load confirmed pickups', error.message);
        return;
      }
      setHistory(data);
    };

    fetchBalance();
    fetchHistory();

    // 1. Listen for balance updates
    const collectorChannel = supabase.channel(`collector-balance-${user.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'collectors',
        filter: `id=eq.${user.id}`
      }, (payload) => {
        if (payload.new.total_weight !== undefined) {
          setTotalWeight(Number(payload.new.total_weight));
        }
      })
      .subscribe();

    // 2. Listen for new confirmed transactions
    const transactionChannel = supabase.channel(`collector-transactions-${user.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'transactions',
        filter: `collector_id=eq.${user.id}`
      }, (payload) => {
        if (payload.new.status === 'confirmed') {
          fetchBalance();
          fetchHistory();
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'transactions',
        filter: `collector_id=eq.${user.id}`
      }, (payload) => {
        if (payload.new.status === 'confirmed') {
          fetchBalance();
          fetchHistory();
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(collectorChannel);
      supabase.removeChannel(transactionChannel);
    };
  }, [user]);

  const handleStartCollecting = () => {
    router.navigate('/(tabs)/home');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: currentTheme.background }]} edges={['top']}>
      <View style={[styles.header, { backgroundColor: currentTheme.headerBg, borderBottomColor: isDark ? 'rgba(255,255,255,0.05)' : 'transparent' }]}>
        <Text style={[styles.headerTitle, { color: currentTheme.textPrimary }]}>{copy('dashboard')}</Text>
        <View style={[styles.historyBtn, { backgroundColor: isDark ? '#1E1E1E' : '#F1F5F9' }]}>
          <MaterialCommunityIcons name="leaf-circle" size={24} color={currentTheme.accent} />
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 104 }]} showsVerticalScrollIndicator={false}>
        {/* Impact Gradient Card */}
        <LinearGradient
          colors={currentTheme.cardGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.gradientCard, { shadowColor: currentTheme.glowColor, shadowOpacity: currentTheme.glowOpacity }]}
        >
          <View style={styles.cardContent}>
            <View style={styles.balanceSection}>
              <Text style={[styles.cardLabel, { color: currentTheme.cardLabel }]}>{copy('lifetime')}</Text>
              <View style={styles.balanceRow}>
                <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.balanceAmount, { color: currentTheme.cardText }]}>{(totalWeight * GameMechanics.POINTS.CO2_PER_KG).toFixed(1)}</Text>
                <Text style={[styles.currencySymbol, { color: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.9)', fontSize: 18 }]}>kg CO₂</Text>
              </View>
              <Text style={[styles.cardLabel, { color: currentTheme.cardLabel, marginTop: 4 }]}>{copy('atmosphere')}</Text>
            </View>

            <View style={[styles.impactBadgeIcon, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
              <MaterialCommunityIcons name="tree-outline" size={48} color={currentTheme.cardText} />
            </View>
          </View>
        </LinearGradient>

        {/* Efficiency Stats Row */}
        <View style={styles.statsRow}>
          <View style={[styles.statBox, { backgroundColor: currentTheme.cardBg, borderColor: currentTheme.border }]}>
            <MaterialCommunityIcons name="scale-balance" size={22} color={currentTheme.accent} style={{ marginBottom: 8 }} />
            <Text style={[styles.statValue, { color: currentTheme.accent }]}>{totalWeight.toFixed(1)}kg</Text>
            <Text style={[styles.statLabel, { color: currentTheme.textSecondary }]}>{copy('recycled')}</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: currentTheme.cardBg, borderColor: currentTheme.border }]}>
            <MaterialCommunityIcons name="lightning-bolt" size={22} color={currentTheme.accent} style={{ marginBottom: 8 }} />
            <Text style={[styles.statValue, { color: currentTheme.accent }]}>{history.length}</Text>
            <Text style={[styles.statLabel, { color: currentTheme.textSecondary }]}>{copy('collections')}</Text>
          </View>
        </View>

        <View style={styles.activitySection}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: currentTheme.textPrimary }]}>{copy('history')}</Text>
            {history.length > 5 && <TouchableOpacity hitSlop={8} onPress={() => setShowAllHistory(prev => !prev)}>
              <Text style={[styles.viewAllText, { color: currentTheme.accent }]}>{showAllHistory ? copy('less') : copy('all')}</Text>
            </TouchableOpacity>}
          </View>

          {history.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <View style={styles.glowContainer}>
                {isDark && <View style={[styles.glowRing, { borderColor: 'rgba(74, 222, 128, 0.3)' }]} />}
                <View style={[styles.iconCircle, { backgroundColor: isDark ? 'rgba(30, 30, 30, 0.5)' : '#F0FDF4' }]}>
                  <MaterialCommunityIcons name="leaf" size={isDark ? 48 : 64} color={currentTheme.accent} />
                </View>
              </View>

              <Text style={[styles.emptyTitle, { color: currentTheme.textPrimary }]}>{copy('empty')}</Text>
              <Text style={[styles.emptyDesc, { color: currentTheme.textSecondary }]}>
                {copy('emptyHelp')}</Text>

              <TouchableOpacity
                style={[styles.startCollectingBtn, { backgroundColor: currentTheme.accent }]}
                onPress={handleStartCollecting}
                activeOpacity={0.9}
              >
                <Text style={[styles.startCollectingText, { color: isDark ? '#000000' : '#FFFFFF' }]}>{copy('begin')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.listContainer}>
              {(showAllHistory ? history : history.slice(0, 5)).map((item) => (
                <View key={item.id} style={[styles.historyItem, { backgroundColor: currentTheme.cardBg, borderColor: currentTheme.border }]}>
                  <View style={[styles.iconBox, { backgroundColor: currentTheme.iconBg }]}>
                    <MaterialCommunityIcons name="check-circle-outline" size={24} color={currentTheme.accent} />
                  </View>
                  <View style={styles.itemDetails}>
                    <Text style={[styles.itemTitle, { color: currentTheme.textPrimary }]}>{copy('collection', { n: item.weight_kg })}</Text>
                    <Text style={[styles.itemSub, { color: currentTheme.textSecondary }]}>
                      {new Date(item.created_at).toLocaleDateString(language)} · {copy('receipt')}
                    </Text>
                  </View>
                  <View style={styles.itemAmountWrapper}>
                    <Text style={[styles.itemAmount, { color: currentTheme.accent }]}>+ {Math.round(item.weight_kg * 10)} {copy('points')}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: currentTheme.iconBg }]}>
                      <Text style={[styles.statusText, { color: currentTheme.accent }]}>{copy('verified')}</Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  headerTitle: {
    ...ui.title, marginRight: 8,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  historyBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 0,
  },
  gradientCard: {
    borderRadius: 24,
    padding: 24,
    width: '100%',
    minHeight: 140,
    marginTop: 24,
    marginBottom: 32,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 8,
  },
  cardContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceSection: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  cardLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  balanceRow: {
    flexWrap: "wrap", columnGap: 8,
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  currencySymbol: {
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 4,
  },
  balanceAmount: {
    flexShrink: 1, fontSize: 38,
    fontWeight: '900',
    letterSpacing: -2,
  },
  impactBadgeIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 32,
  },
  statBox: {
    flex: 1,
    padding: 14,
    ...ui.card,
    alignItems: 'center',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 4,
  },
  statLabel: {
    textAlign: "center",
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  withdrawText: {
    fontWeight: '800',
    fontSize: 14,
  },
  activitySection: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  sectionTitle: {
    flex: 1, marginRight: 8,
    fontSize: 18,
    fontWeight: '700',
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '600',
  },
  // Empty State
  emptyStateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 40,
    paddingHorizontal: 20,
  },
  glowContainer: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    position: 'relative',
  },
  glowRing: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderRadius: 70,
    borderWidth: 1,
    opacity: 0.5,
  },
  iconCircle: {
    width: 120,
    height: 120, // Keep large for light mode, style above handles content
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
    maxWidth: 260,
  },
  startCollectingBtn: { ...ui.action, ...ui.floating, paddingHorizontal: 24 },
  startCollectingText: ui.label,
  // Item List
  listContainer: {
    gap: 12,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    ...ui.card,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  itemDetails: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  itemSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  itemAmountWrapper: {
    maxWidth: "40%", marginLeft: 6,
    alignItems: 'flex-end',
  },
  itemAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
  statusBadge: {
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
