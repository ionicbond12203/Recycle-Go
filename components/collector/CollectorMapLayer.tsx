import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Text, View } from 'react-native';
import MapView, { MapMarker, Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import type { ThemeColors } from '../../constants/Colors';
import GuardedDirectionsPolyline from '../maps/GuardedDirectionsPolyline';
import type { RouteMetrics } from '../../lib/algorithms';
import { fetchElevationGain, fetchGreenRoute } from '../../lib/greenRouting';
import { selectPaidRouteStops } from '../../lib/routeCostPolicy';
import type { CollectorAppState, Job, MapType } from '../../types';
import type { AlgorithmMode, Coordinate, DirectionsLeg, NavigationMode } from '../../types/collector';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

function StopMarker({ job, index, selected, current, onPress }: {
  job: Job; index: number; selected?: boolean; current?: boolean; onPress?: () => void;
}) {
  const color = current ? '#C2410C' : index ? '#047857' : '#475569';
  return (
    <Marker
      coordinate={{ latitude: job.latitude, longitude: job.longitude }}
      title={onPress ? undefined : job.address}
      accessibilityLabel={index ? `Stop ${index}, ${job.address}` : job.address}
      zIndex={current || selected ? 5 : index ? 3 : 1}
      onPress={onPress}
    >
      <View style={[styles.jobMarkerPin, { backgroundColor: color, borderColor: selected ? '#FBBF24' : '#FFF' }]}>
        {current || !index
          ? <MaterialCommunityIcons name={current ? 'flag' : 'recycle'} size={19} color="#FFF" />
          : <Text style={{ color: '#FFF', fontWeight: '900' }}>{index}</Text>}
      </View>
      <View style={[styles.pinPointer, { alignSelf: 'center', borderTopColor: color }]} />
    </Marker>
  );
}

interface CollectorMapLayerProps {
  mapRef: React.RefObject<MapView | null>;
  collectorMarkerRef: React.RefObject<MapMarker | null>;
  colors: ThemeColors;
  height: number;
  arrivalHeight: number;
  mapType: MapType;
  region: Coordinate & { latitudeDelta: number; longitudeDelta: number };
  permission: boolean;
  located: boolean;
  driverLocation: Coordinate;
  routeOrigin: Coordinate;
  appState: CollectorAppState;
  navigationMode: NavigationMode;
  activeJob: Job | null;
  availableJobs: Job[];
  activeQueue: Job[];
  completedStops: number;
  algorithmMode: AlgorithmMode;
  onPan: () => void;
  retry: number;
  heading: number;
  panelHeight: number;
  googleMapsApiKey: string;
  showFullQueueRoute: boolean;
  onMarkerPress: (job: Job) => void;
  onRouteReady: (legs: DirectionsLeg[]) => void;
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
  onRouteReady: (legs: DirectionsLeg[]) => void;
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
  const readyRef = React.useRef(onRouteReady);
  readyRef.current = onRouteReady;
  const [coordinates, setCoordinates] = React.useState<Coordinate[]>([]);

  React.useEffect(() => {
    let cancelled = false;

    fetchGreenRoute(origin, stops, apiKey)
      .then((result) => {
        if (cancelled) return;
        setCoordinates(result.coordinates);
        readyRef.current(result.legs);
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
  // Address and contact lookups can replace job objects without changing the route.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, apiKey, onRouteMetricsReady, onRouteError]);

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
  located,
  driverLocation,
  routeOrigin,
  appState,
  navigationMode,
  activeJob,
  availableJobs,
  activeQueue,
  completedStops,
  algorithmMode,
  onPan,
  retry,
  heading,
  panelHeight,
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
    retry,
    JSON.stringify(routeStops),
    algorithmMode,
    routeOrigin.latitude.toFixed(5),
    routeOrigin.longitude.toFixed(5),
    showFullQueueRoute && appState === 'navigating'
      ? activeQueue.map((job: Job) => job.id).join('-')
      : 'active-leg',
  ].join(':');

  const latestKey = React.useRef(routeKey);
  latestKey.current = routeKey;
  return (
    <MapView
      ref={mapRef}
      style={[styles.map, { bottom: arrived ? arrivalHeight : appState === 'request_received' || appState === 'navigating' ? Math.min(panelHeight, height * 0.72) : 0 }]}
      onPanDrag={onPan}
      onMapReady={focusPickup}
      mapType={mapType}
      provider={PROVIDER_GOOGLE}
      initialRegion={region}
      showsUserLocation={permission && !activeJob && appState !== 'request_received'}
      showsCompass={false}
      showsMyLocationButton={false}
      // Keep the camera still when a marker is tapped so the next marker stays where it was.
      moveOnMarkerPress={false}
      mapPadding={{ top: appState === 'driving' && navigationMode === 'internal' ? height * 0.25 : 0, bottom: 0, left: 0, right: 0 }}
    >
      {located && (activeJob || appState === 'request_received') && (
        <Marker ref={collectorMarkerRef} coordinate={driverLocation} title="You" flat rotation={heading} anchor={{ x: 0.5, y: 0.5 }} zIndex={4}>
          <View style={styles.truckIconContainer}><MaterialCommunityIcons name="navigation" size={22} color="#FFF" /></View>
        </Marker>
      )}
      {appState === 'request_received' && availableJobs.map(job => (
        <StopMarker
          key={job.id}
          job={job}
          selected={activeJob?.id === job.id}
          index={activeQueue.findIndex(item => item.id === job.id) + 1}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onMarkerPress(job);
          }}
        />
      ))}
      {(appState === 'navigating' || appState === 'driving' || arrived) &&
        activeQueue.map((job, index) => (
          <StopMarker key={job.id} job={job} index={completedStops + index + 1} current={activeJob?.id === job.id} />
        ))}
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && located && activeJob && algorithmMode === 'green' && routeStops.length > 0 && (
        <GreenRoutePolyline
          key={activeJob.id}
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
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && located && activeJob && algorithmMode === 'standard' && (
        <GuardedDirectionsPolyline
          key={activeJob.id}
          retry={retry}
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
            onRouteReady(result.response.routes[0].legs ?? []);
            // Compute path-sampled elevation for consistent measurement with Green mode
            if (googleMapsApiKey && result.coordinates?.length > 1) {
              fetchElevationGain(result.coordinates, googleMapsApiKey).then(elevGain => {
                if (latestKey.current !== routeKey) return;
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
