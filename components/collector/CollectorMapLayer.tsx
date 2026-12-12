import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Text, View } from 'react-native';
import MapView, { MapMarker, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import Animated, {
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';
import type { ThemeColors } from '../../constants/Colors';
import GuardedDirectionsPolyline from '../maps/GuardedDirectionsPolyline';
import type { RouteMetrics } from '../../lib/algorithms';
import { fetchElevationGain, fetchGreenRoute } from '../../lib/greenRouting';
import { selectPaidRouteStops } from '../../lib/routeCostPolicy';
import type { CollectorAppState, Job, MapType } from '../../types';
import type { AlgorithmMode, Coordinate, NavigationMode } from '../../types/collector';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

interface AnimatedMarkerProps {
  job: Job;
  isSelected: boolean;
  isInQueue: boolean;
  queueIndex: number;
  markerDistanceText: string;
  pulseValue: SharedValue<number>;
  colors: ThemeColors;
  onPress: (job: Job) => void;
}

const AnimatedMarker = React.memo(function AnimatedMarker({ job, isSelected, isInQueue, queueIndex, markerDistanceText, pulseValue, colors, onPress }: AnimatedMarkerProps) {
  const animatedRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(pulseValue.value, [0, 1], [1, 2.5]) }],
    opacity: interpolate(pulseValue.value, [0, 0.5, 1], [0.6, 0.3, 0]),
  }));

  return (
    <Marker
      coordinate={{ latitude: job.latitude, longitude: job.longitude }}
      onPress={() => onPress(job)}
    >
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        {!isInQueue && (
          <Animated.View style={[
            styles.pulseRing,
            { borderColor: colors.primary },
            animatedRingStyle
          ]} />
        )}

        <View style={styles.distanceBadge}><Text style={styles.distanceText}>{markerDistanceText}</Text></View>

        <View style={[
          styles.jobMarkerContainer,
          (isSelected || isInQueue) && { transform: [{ scale: 1.15 }] }
        ]}>
          <View style={[
            styles.jobMarkerPin,
            { backgroundColor: isInQueue ? '#4CAF50' : isSelected ? '#FF5722' : colors.primary },
            (isSelected || isInQueue) && { borderWidth: 2, borderColor: '#FFF' }
          ]}>
            {isInQueue ? (
              <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>{queueIndex}</Text>
            ) : (
              <MaterialCommunityIcons name="recycle" size={18} color="#fff" />
            )}
          </View>
          <View style={[
            styles.pinPointer,
            { borderTopColor: isInQueue ? '#4CAF50' : isSelected ? '#FF5722' : colors.primary }
          ]} />
        </View>

        {!isInQueue && !isSelected && (
          <View style={styles.tapHint}>
            <Text style={styles.tapHintText}>TAP</Text>
          </View>
        )}
      </View>
    </Marker>
  );
});

interface CollectorMapLayerProps {
  mapRef: React.RefObject<MapView | null>;
  collectorMarkerRef: React.RefObject<MapMarker | null>;
  colors: ThemeColors;
  height: number;
  arrivalHeight: number;
  mapType: MapType;
  region: Coordinate & { latitudeDelta: number; longitudeDelta: number };
  permission: boolean;
  driverLocation: Coordinate;
  routeOrigin: Coordinate;
  appState: CollectorAppState;
  navigationMode: NavigationMode;
  activeJob: Job | null;
  availableJobs: Job[];
  activeQueue: Job[];
  completedStops: number;
  routeInfo: { distance: number; duration: number } | null;
  algorithmMode: AlgorithmMode;
  pulseValue: SharedValue<number>;
  googleMapsApiKey: string;
  showFullQueueRoute: boolean;
  onMarkerPress: (job: Job) => void;
  onRouteReady: (info: { distance: number; duration: number }) => void;
  onRouteMetricsReady: (metrics: RouteMetrics) => void;
  onRouteError: (error: unknown) => void;
}

interface GreenRoutePolylineProps {
  routeKey: string;
  origin: Coordinate;
  stops: Coordinate[];
  apiKey: string;
  strokeWidth: number;
  strokeColor: string;
  onRouteReady: (info: { distance: number; duration: number }) => void;
  onRouteMetricsReady: (metrics: RouteMetrics) => void;
  onRouteError: (error: unknown) => void;
}

function GreenRoutePolyline({
  routeKey,
  origin,
  stops,
  apiKey,
  strokeWidth,
  strokeColor,
  onRouteReady,
  onRouteMetricsReady,
  onRouteError,
}: GreenRoutePolylineProps) {
  const [coordinates, setCoordinates] = React.useState<Coordinate[]>([]);

  React.useEffect(() => {
    let cancelled = false;

    fetchGreenRoute(origin, stops, apiKey)
      .then((result) => {
        if (cancelled) return;
        setCoordinates(result.coordinates);
        onRouteReady({
          distance: result.metrics.distance / 1000,
          duration: result.metrics.duration / 60,
        });
        onRouteMetricsReady(result.metrics);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Green route alternative failed:', error);
        onRouteError(error);
      });

    return () => {
      cancelled = true;
    };
  }, [routeKey, origin, stops, apiKey, onRouteReady, onRouteMetricsReady, onRouteError]);

  if (coordinates.length < 2) return null;

  return (
    <Polyline
      coordinates={coordinates}
      strokeWidth={strokeWidth}
      strokeColor={strokeColor}
      lineCap="round"
      lineJoin="round"
    />
  );
}

export default function CollectorMapLayer({
  mapRef,
  collectorMarkerRef,
  colors,
  height,
  arrivalHeight,
  mapType,
  region,
  permission,
  driverLocation,
  routeOrigin,
  appState,
  navigationMode,
  activeJob,
  availableJobs,
  activeQueue,
  completedStops,
  routeInfo,
  algorithmMode,
  pulseValue,
  googleMapsApiKey,
  showFullQueueRoute,
  onMarkerPress,
  onRouteReady,
  onRouteMetricsReady,
  onRouteError,
}: CollectorMapLayerProps) {
  // Center the pickup in the visible map even when restoring an arrived stop.
  const arrived = appState === 'arrived';
  const latitude = activeJob?.latitude;
  const longitude = activeJob?.longitude;
  const focusPickup = React.useCallback(() => {
    if (arrived && latitude != null && longitude != null) {
      mapRef.current?.animateCamera({ center: { latitude, longitude }, pitch: 0, heading: 0, zoom: 18 });
    }
  }, [arrived, latitude, longitude, mapRef]);
  React.useEffect(() => { focusPickup(); }, [focusPickup, arrivalHeight]);

  const routeStops = React.useMemo(
    () => selectPaidRouteStops(appState, showFullQueueRoute, activeJob, activeQueue)
      .map((job) => ({ latitude: job.latitude, longitude: job.longitude })),
    [showFullQueueRoute, appState, activeQueue, activeJob]
  );
  const routeKey = [
    activeJob?.id || 'route',
    algorithmMode,
    routeOrigin.latitude.toFixed(5),
    routeOrigin.longitude.toFixed(5),
    showFullQueueRoute && appState === 'navigating'
      ? activeQueue.map((job: Job) => job.id).join('-')
      : 'active-leg',
  ].join(':');

  return (
    <MapView
      key={activeJob ? 'map-with-route' : 'map'}
      ref={mapRef}
      style={[styles.map, arrived && { bottom: arrivalHeight }]}
      onMapReady={focusPickup}
      mapType={mapType}
      provider={PROVIDER_GOOGLE}
      initialRegion={region}
      showsUserLocation={permission}
      showsCompass={false}
      showsMyLocationButton={false}
      // Keep the camera still when a marker is tapped so the next marker stays where it was.
      moveOnMarkerPress={false}
      mapPadding={{ top: appState === 'driving' && navigationMode === 'internal' ? height * 0.25 : 0, bottom: 0, left: 0, right: 0 }}
    >
      <Marker ref={collectorMarkerRef} coordinate={driverLocation} title="You">
        <View style={styles.truckIconContainer}><MaterialCommunityIcons name="truck" size={24} color="#fff" /></View>
      </Marker>
      {appState === 'request_received' && availableJobs.map((job: Job) => (
        <AnimatedMarker
          key={job.id}
          job={job}
          isSelected={activeJob?.id === job.id}
          isInQueue={!!activeQueue.find((q: Job) => q.id === job.id)}
          queueIndex={activeQueue.findIndex((q: Job) => q.id === job.id) + 1}
          markerDistanceText={(activeJob?.id === job.id && routeInfo) ? `${(routeInfo.distance).toFixed(1)} km` : job.distanceLabel}
          pulseValue={pulseValue}
          colors={colors}
          onPress={(j) => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onMarkerPress(j);
          }}
        />
      ))}
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && activeQueue.length > 0 && activeQueue.map((job: Job, index: number) => {
        const isCurrent = activeJob?.id === job.id;
        return (
          <Marker
            key={job.id}
            coordinate={{ latitude: job.latitude, longitude: job.longitude }}
            title={job.address || `Stop ${completedStops + index + 1}`}
          >
            <View style={[
              styles.jobMarker,
              isCurrent ? { backgroundColor: colors.primary } : { backgroundColor: '#777777', transform: [{ scale: 0.85 }] }
            ]}>
              {isCurrent ? (
                <MaterialCommunityIcons name="recycle" size={20} color="#fff" />
              ) : (
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>{completedStops + index + 1}</Text>
              )}
            </View>
          </Marker>
        );
      })}
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && activeQueue.length === 0 && activeJob && (
        <Marker coordinate={{ latitude: activeJob.latitude, longitude: activeJob.longitude }} title="Pickup">
          <View style={styles.jobMarker}><MaterialCommunityIcons name="recycle" size={20} color="#fff" /></View>
        </Marker>
      )}
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && activeJob && algorithmMode === 'green' && routeStops.length > 0 && (
        <GreenRoutePolyline
          routeKey={routeKey}
          origin={routeOrigin}
          stops={routeStops}
          apiKey={googleMapsApiKey || ""}
          strokeWidth={appState === 'driving' && navigationMode === 'internal' ? 8 : 5}
          strokeColor="#2E7D32"
          onRouteReady={onRouteReady}
          onRouteMetricsReady={onRouteMetricsReady}
          onRouteError={onRouteError}
        />
      )}
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && activeJob && algorithmMode === 'standard' && (
        <GuardedDirectionsPolyline
          origin={routeOrigin}
          destination={
            routeStops.length > 1
              ? routeStops[routeStops.length - 1]
              : { latitude: activeJob.latitude, longitude: activeJob.longitude }
          }
          waypoints={
            routeStops.length > 1
              ? routeStops.slice(0, -1)
              : undefined
          }
          apiKey={googleMapsApiKey || ""}
          strokeWidth={appState === 'driving' && navigationMode === 'internal' ? 8 : 5}
          strokeColor={colors.mapRoute}
          mode="driving"
          onReady={(result) => {
            onRouteReady({ distance: result.distance, duration: result.duration });
            // Compute path-sampled elevation for consistent measurement with Green mode
            if (googleMapsApiKey && result.coordinates?.length > 1) {
              fetchElevationGain(result.coordinates, googleMapsApiKey).then(elevGain => {
                onRouteMetricsReady({
                  distance: result.distance * 1000,
                  duration: result.duration * 60,
                  elevationGain: elevGain,
                  energyScore: 0,
                  mode: 'standard',
                } as RouteMetrics);
              }).catch(onRouteError);
            }
          }}
          onError={onRouteError}
        />
      )}
    </MapView>
  );
}
