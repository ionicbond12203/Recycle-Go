import { StyleSheet } from "react-native";

export const CONTRIBUTOR_THEME = {
  light: {
    primary: "#2D5A27",
    secondary: "#4A7043",
    background: "#F8F9F8",
    card: "#FFFFFF",
    text: "#1e293b",
    textSecondary: "#64748b",
    border: "#f1f5f9",
  },
  dark: {
    primary: "#4ADE80",
    secondary: "#2D5A27",
    background: "#121412",
    card: "#1E201E",
    text: "#f1f5f9",
    textSecondary: "#94a3b8",
    border: "#334155",
  },
} as const;

export const contributorPageStyles = StyleSheet.create({
  container: { flex: 1 },
  floatingNavContainer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 24 },
  floatingNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 32, paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 20, elevation: 10 },
  navItem: { alignItems: 'center', padding: 8 },
  navLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  centerBtnContainer: { position: 'relative', top: -25 },
  cameraButton: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center', borderWidth: 4, shadowColor: "#2D5A27", shadowOpacity: 0.3, shadowRadius: 10, elevation: 8 },
  cartBadge: { position: 'absolute', top: 0, right: 0, width: 8, height: 8, borderRadius: 4, backgroundColor: 'red' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  successCard: { width: '85%', borderRadius: 32, padding: 32, alignItems: 'center', elevation: 20 },
  successImageCircle: { width: 100, height: 100, borderRadius: 50, justifyContent: 'center', alignItems: 'center', marginBottom: 24, borderWidth: 6, marginTop: -70, shadowColor: "#000", shadowOpacity: 0.1, elevation: 5 },
  successImage: { width: 50, height: 80, resizeMode: 'contain' },
  successTitle: { fontSize: 24, fontWeight: '800' },
  primaryButton: { paddingVertical: 18, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badgeBtn: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  countBadge: { backgroundColor: 'rgba(255,255,255,0.3)', width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  countText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  ecoFabTarget: { position: 'absolute', bottom: 130, right: 24, width: 56, height: 56 },
  ecoFab: { width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center', shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 10, elevation: 6, borderWidth: 1 },
});
