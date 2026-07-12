import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import MapViewDirections from 'react-native-maps-directions';
import Animated, {
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated';
import type { RouteMetrics } from '../../lib/algorithms';
import { fetchElevationGain, fetchGreenRoute } from '../../lib/greenRouting';
import type { CollectorAppState, Job, MapType } from '../../types';
import type { AlgorithmMode, Coordinate, NavigationMode } from '../../types/collector';

interface AnimatedMarkerProps {
  job: Job;
  isSelected: boolean;
  isInQueue: boolean;
  queueIndex: number;
  markerDistanceText: string;
  pulseValue: any;
  colors: any;
  styles: any;
  onPress: (job: Job) => void;
}

const AnimatedMarker = React.memo(function AnimatedMarker({ job, isSelected, isInQueue, queueIndex, markerDistanceText, pulseValue, colors, styles, onPress }: AnimatedMarkerProps) {
  const animatedRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(pulseValue.value, [0, 1], [1, 2.5]) }],
    opacity: interpolate(pulseValue.value, [0, 0.5, 1], [0.6, 0.3, 0]),
  }));

  return (
    <Marker
      coordinate={{ latitude: job.latitude, longitude: job.longitude }}
      onPress={() => onPress(job)}
      {...{} as any}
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
  collectorMarkerRef: React.RefObject<any>;
  styles: any;
  colors: any;
  height: number;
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
  routeInfo: { distance: number; duration: number } | null;
  algorithmMode: AlgorithmMode;
  pulseValue: any;
  googleMapsApiKey: string;
  onMarkerPress: (job: Job) => void;
  onRouteReady: (info: { distance: number; duration: number }) => void;
  onRouteMetricsReady: (metrics: RouteMetrics) => void;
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
}: GreenRoutePolylineProps) {
  const [coordinates, setCoordinates] = React.useState<Coordinate[]>([]);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setCoordinates([]);
    setFailed(false);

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
        setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [routeKey, origin, stops, apiKey, onRouteReady, onRouteMetricsReady]);

  if (failed || coordinates.length < 2) return null;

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
  styles,
  colors,
  height,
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
  routeInfo,
  algorithmMode,
  pulseValue,
  googleMapsApiKey,
  onMarkerPress,
  onRouteReady,
  onRouteMetricsReady,
}: CollectorMapLayerProps) {
  const routeStops = React.useMemo(() => (
    activeQueue.length > 0
      ? activeQueue.map((job: Job) => ({ latitude: job.latitude, longitude: job.longitude }))
      : activeJob
        ? [{ latitude: activeJob.latitude, longitude: activeJob.longitude }]
        : []
  ), [activeQueue, activeJob]);
  const routeKey = [
    activeJob?.id || 'route',
    algorithmMode,
    routeOrigin.latitude.toFixed(5),
    routeOrigin.longitude.toFixed(5),
    activeQueue.map((job: Job) => job.id).join('-'),
  ].join(':');

  return (
    <MapView
      key={activeJob ? 'map-with-route' : 'map'}
      {...{ ref: mapRef } as any}
      style={styles.map}
      mapType={mapType}
      provider={PROVIDER_GOOGLE}
      initialRegion={region}
      showsUserLocation={permission}
      showsCompass={false}
      showsMyLocationButton={false}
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
          styles={styles}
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
            title={job.address || `Stop ${index + 1}`}
          >
            <View style={[
              styles.jobMarker,
              isCurrent ? { backgroundColor: colors.primary } : { backgroundColor: '#777777', transform: [{ scale: 0.85 }] }
            ]}>
              {isCurrent ? (
                <MaterialCommunityIcons name="recycle" size={20} color="#fff" />
              ) : (
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: 'bold' }}>{index + 1}</Text>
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
      {(appState === 'request_received' || appState === 'navigating' || appState === 'driving') && activeJob && algorithmMode === 'green' && routeStops.length > 0 && (
        <GreenRoutePolyline
          routeKey={routeKey}
          origin={routeOrigin}
          stops={routeStops}
          apiKey={googleMapsApiKey || ""}
          strokeWidth={appState === 'driving' && navigationMode === 'internal' ? 8 : 5}
          strokeColor="#2E7D32"
          onRouteReady={onRouteReady}
          onRouteMetricsReady={onRouteMetricsReady}
        />
      )}
      {(appState === 'request_received' || appState === 'navigating' || appState === 'driving') && activeJob && algorithmMode === 'standard' && (
        <MapViewDirections
          key={routeKey}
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
          apikey={googleMapsApiKey || ""}
          strokeWidth={appState === 'driving' && navigationMode === 'internal' ? 8 : 5}
          strokeColor={colors.mapRoute}
          mode="DRIVING"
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
              }).catch(() => {});
            }
          }}
        />
      )}
    </MapView>
  );
}
