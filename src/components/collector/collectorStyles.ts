import { StyleSheet } from 'react-native';

// Shared geometry. Surfaces and foregrounds come from the current theme.
export const collectorStyles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1 },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  action: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    minHeight: 52, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 16, gap: 8,
  },
  label: { fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  notice: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  title: { fontSize: 20, fontWeight: '800', flexShrink: 1 },
  floating: {
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12, shadowRadius: 10, elevation: 6,
  },
});
