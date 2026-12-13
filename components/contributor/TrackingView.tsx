import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import GuardedDirectionsPolyline from "../maps/GuardedDirectionsPolyline";
import UserAvatar from "../UserAvatar";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTheme } from "../../contexts/ThemeContext";
import { getHaversineDistance } from "../../lib/algorithms";
import { shouldNotifyBillableApiError } from "../../lib/googleApiCostGuard";
import { shouldRefreshRoute } from "../../lib/routeRefreshPolicy";
import type { Coordinate } from "../../types/collector";

const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY!;

interface TrackingViewProps {
    userLocation: { latitude: number; longitude: number } | null;
    collectorLocation: { latitude: number; longitude: number } | null;
    routeInfo: { distance: number; duration: number } | null;
    onOpenChat: () => void;
    onCallCollector: () => void;
    onBack: () => void;
    setRouteInfo: (info: { distance: number, duration: number }) => void;
    onConfirmCollection?: () => void;
    collectorName?: string;
    collectorAvatar?: string;
    isRequestActive?: boolean;
}

export default function TrackingView({
    userLocation,
    collectorLocation,
    routeInfo,
    onOpenChat,
    onCallCollector,
    onBack,
    setRouteInfo,
    onConfirmCollection,
    collectorName,
    collectorAvatar,
    isRequestActive = false
}: TrackingViewProps) {
    const { t } = useLanguage();
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const mapRef = React.useRef<MapView>(null);
    const markerRef = React.useRef<any>(null);
    const [routeOrigin, setRouteOrigin] = React.useState<Coordinate | null>(null);
    const lastRouteRefreshAtRef = React.useRef(0);

    // Keep the truck marker live, but refresh the billable Directions route at
    // most once per minute and only after meaningful movement. A five-minute
    // maximum refresh keeps ETA reasonably current on slower trips.
    React.useEffect(() => {
        const frame = requestAnimationFrame(() => {
            if (!collectorLocation) {
                setRouteOrigin(null);
                lastRouteRefreshAtRef.current = 0;
                return;
            }

            const now = Date.now();
            if (routeOrigin) {
                const movedMeters = getHaversineDistance(
                    routeOrigin.latitude, routeOrigin.longitude,
                    collectorLocation.latitude, collectorLocation.longitude
                );
                if (!shouldRefreshRoute(now - lastRouteRefreshAtRef.current, movedMeters)) return;
            }
            setRouteOrigin(collectorLocation);
            lastRouteRefreshAtRef.current = now;
        });
        return () => cancelAnimationFrame(frame);
    }, [collectorLocation, routeOrigin]);

    // Auto-focus on user location when first loaded (before collector tracking)
    React.useEffect(() => {
        if (userLocation && !collectorLocation && mapRef.current) {
            mapRef.current.animateToRegion({
                latitude: userLocation.latitude,
                longitude: userLocation.longitude,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
            }, 1000);
        }
    }, [collectorLocation, userLocation]);

    // Fit to both locations when collector is tracking
    React.useEffect(() => {
        if (userLocation && collectorLocation && mapRef.current) {
            mapRef.current.fitToCoordinates([userLocation, collectorLocation], {
                edgePadding: { top: 100, right: 50, bottom: 400, left: 50 },
                animated: true
            });
        }
    }, [collectorLocation, userLocation]);

    // Smoothly animate marker when location updates
    React.useEffect(() => {
        if (collectorLocation && markerRef.current) {
            markerRef.current.animateMarkerToCoordinate(collectorLocation, 1000);
        }
    }, [collectorLocation]);

    const renderMapContent = () => (
        <>
            {collectorLocation && routeOrigin && userLocation && (
                <GuardedDirectionsPolyline
                    origin={routeOrigin}
                    destination={userLocation}
                    apiKey={GOOGLE_MAPS_API_KEY}
                    strokeWidth={5}
                    strokeColor={colors.trackingBlue}
                    onReady={(result) => setRouteInfo({ distance: result.distance, duration: result.duration })}
                    onError={(error) => {
                        console.error('Contributor route refresh failed:', error);
                        if (shouldNotifyBillableApiError(error)) {
                            Alert.alert('Google API cost protection', error instanceof Error ? error.message : 'Route refresh was blocked.');
                        }
                    }}
                />
            )}
            {collectorLocation && (
                <Marker 
                    ref={markerRef}
                    coordinate={collectorLocation} 
                    title={t('auth.roles.collector')}
                >
                    <View style={[styles.truckMarker, { backgroundColor: colors.truckMarkerBg }]}>
                        <MaterialCommunityIcons name="truck-delivery" size={20} color={colors.textInverse} />
                    </View>
                </Marker>
            )}
        </>
    );

    const renderIdleSheet = () => (
        <View style={[styles.bottomSheet, { paddingBottom: insets.bottom + 20, backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.divider }]} />
            <View style={[styles.statusIcon, { backgroundColor: colors.badgeBackground }]}>
                <MaterialCommunityIcons name="map-marker-radius" size={30} color={colors.primary} />
            </View>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('tracking.noActivePickup')}</Text>
            <Text style={[styles.confirmText, { color: colors.textSecondary }]}>
                {t('tracking.noActivePickupDesc')}
            </Text>
            <TouchableOpacity style={[styles.mainActionButton, { backgroundColor: colors.primary, shadowColor: colors.primary }]} onPress={onBack}>
                <MaterialCommunityIcons name="cart-arrow-right" size={20} color={colors.textInverse} />
                <Text style={[styles.mainActionText, { color: colors.textInverse }]}>{t('tracking.backToCart')}</Text>
            </TouchableOpacity>
        </View>
    );

    const renderWaitingSheet = () => (
        <View style={[styles.bottomSheet, { paddingBottom: insets.bottom + 20, backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.divider }]} />
            <View style={[styles.statusIcon, { backgroundColor: colors.trackingBlueLight }]}>
                <ActivityIndicator color={colors.trackingBlue} />
            </View>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{t('tracking.pickupRequestSent')}</Text>
            <Text style={[styles.confirmText, { color: colors.textSecondary }]}>
                {t('tracking.waitingCollectorDesc')}
            </Text>
            <View style={[styles.waitingPanel, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}>
                <MaterialCommunityIcons name="truck-fast" size={24} color={colors.trackingBlue} />
                <View style={{ flex: 1 }}>
                    <Text style={[styles.waitingTitle, { color: colors.text }]}>{t('tracking.searchingCollectors')}</Text>
                    <Text style={[styles.waitingSub, { color: colors.textSecondary }]}>{t('tracking.locationShared')}</Text>
                </View>
            </View>
        </View>
    );

    const renderTrackingSheet = () => (
        <View style={[styles.bottomSheet, { paddingBottom: insets.bottom + 20, backgroundColor: colors.card, borderColor: colors.border, shadowColor: colors.shadow }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.divider }]} />

            <View style={styles.trackingHeader}>
                <View>
                    <Text style={[styles.etaTime, { color: colors.text }]}>
                        {routeInfo ? (routeInfo.duration < 1 ? t('tracking.lessThanMinute') : `${Math.ceil(routeInfo.duration)} ${t('tracking.mins')}`) : "..."}
                    </Text>
                    <Text style={[styles.etaStatus, { color: colors.textSecondary }]}>
                        {routeInfo && routeInfo.duration < 1 ? t('tracking.nearby') : t('tracking.onTheWay')}
                    </Text>
                </View>
                <View style={[styles.truckIconLarge, { backgroundColor: colors.trackingBlueLight, shadowColor: colors.trackingBlue }]}>
                    <MaterialCommunityIcons name="truck-fast" size={30} color={colors.trackingBlue} />
                </View>
            </View>

            <View style={[styles.progressBarBg, { backgroundColor: colors.progressBarBackground }]}>
                <View style={[styles.progressBarFill, { width: '60%', backgroundColor: colors.trackingBlue }]} />
            </View>

            {/* Confirm Collection Button */}
            {onConfirmCollection && (
                <TouchableOpacity style={[styles.mainActionButton, { marginBottom: 20, backgroundColor: colors.primary, shadowColor: colors.primary }]} onPress={onConfirmCollection}>
                    <Text style={[styles.mainActionText, { color: colors.textInverse }]}>{t('actions.confirmCollection')}</Text>
                </TouchableOpacity>
            )}

            <View style={[styles.driverRow, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}>
                <UserAvatar uri={collectorAvatar} name={collectorName} style={styles.driverAvatar} backgroundColor={colors.border} />
                <View style={{ flex: 1, marginLeft: 15 }}>
                    <Text style={[styles.driverName, { color: colors.text }]}>{collectorName || t('tracking.assignedCollector')}</Text>
                    <Text style={[styles.driverPlate, { color: colors.textSecondary }]}>{t('tracking.verifiedPickup')}</Text>
                </View>

                <TouchableOpacity style={[styles.callBtn, { backgroundColor: colors.background }]} onPress={onOpenChat}>
                    <Ionicons name="chatbubble" size={20} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity style={[styles.callBtn, { marginLeft: 10, backgroundColor: colors.background }]} onPress={onCallCollector}>
                    <Ionicons name="call" size={20} color={colors.text} />
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <View style={{ flex: 1 }}>
            <MapView
                key={collectorLocation ? 'tracking-with-route' : 'tracking'}
                ref={mapRef}
                style={StyleSheet.absoluteFill}
                provider={PROVIDER_GOOGLE}

                initialRegion={{
                    latitude: userLocation?.latitude || 3.1390,
                    longitude: userLocation?.longitude || 101.6869,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                }}
                showsUserLocation={true}
            >
                {renderMapContent()}
            </MapView>

            <TouchableOpacity style={[styles.backButtonAbsolute, { top: Math.max(insets.top, 34) + 8, backgroundColor: colors.card, borderColor: colors.border }]} onPress={onBack}>
                <Ionicons name="chevron-back" size={24} color={colors.text} />
            </TouchableOpacity>

            {collectorLocation ? renderTrackingSheet() : isRequestActive ? renderWaitingSheet() : renderIdleSheet()}
        </View>
    );
}

const styles = StyleSheet.create({
    truckMarker: { padding: 8, borderRadius: 20, borderWidth: 2, borderColor: '#fff' },
    bottomSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, padding: 20, shadowOpacity: 0.18, shadowRadius: 14, elevation: 18 },
    dragHandle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
    sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    statusIcon: { width: 58, height: 58, borderRadius: 18, justifyContent: 'center', alignItems: 'center', alignSelf: 'center', marginBottom: 14 },
    sheetTitle: { fontSize: 21, fontWeight: '900', textAlign: 'center', marginBottom: 8 },
    confirmText: { marginBottom: 20, textAlign: 'center', lineHeight: 21 },
    mainActionButton: { minHeight: 54, paddingVertical: 16, borderRadius: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, shadowOpacity: 0.22, shadowRadius: 8, elevation: 4 },
    mainActionText: { fontSize: 16, fontWeight: '900' },
    waitingPanel: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, padding: 14 },
    waitingTitle: { fontSize: 15, fontWeight: '900' },
    waitingSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
    backButtonAbsolute: { position: 'absolute', left: 20, padding: 8, borderRadius: 12, borderWidth: 1, shadowOpacity: 0.1, elevation: 2 },
    trackingHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
    etaTime: { fontSize: 28, fontWeight: '800' },
    etaStatus: { fontSize: 14, marginTop: 2 },
    truckIconLarge: { width: 60, height: 60, borderRadius: 18, justifyContent: 'center', alignItems: 'center', shadowOpacity: 0.16, shadowRadius: 10, elevation: 4 },
    progressBarBg: { height: 6, borderRadius: 3, marginBottom: 20, width: '100%' },
    progressBarFill: { height: 6, borderRadius: 3 },
    driverRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1 },
    driverAvatar: { width: 50, height: 50, borderRadius: 16 },
    driverName: { fontSize: 16, fontWeight: 'bold' },
    driverPlate: { fontSize: 12, marginTop: 2 },
    callBtn: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});
