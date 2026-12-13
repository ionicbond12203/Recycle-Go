import { pickupAddress } from '../../domain/collector/pickupRoute';
import { useCollectorText } from '../../hooks/collector/useCollectorText';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import type { ThemeColors } from '../../constants/Colors';
import GuardedDirectionsPolyline from '../maps/GuardedDirectionsPolyline';
import type { RouteMetrics } from '../../lib/algorithms';
import { fetchElevationGain, fetchGreenRoute } from '../../lib/greenRouting';
import { selectPaidRouteStops } from '../../lib/routeCostPolicy';
import type { CollectorAppState, Job, MapType } from '../../types';
import type { AlgorithmMode, Coordinate, DirectionsLeg, NavigationMode } from '../../types/collector';
import { collectorHomeStyles as styles } from './collectorHomeStyles';

const lightGuidanceStyle = [
  { elementType: 'geometry', stylers: [{ color: '#F1F3F5' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#334155' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#CDEBD5' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#CBD5E1' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#FFE2A8' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#B9DEFA' }] },
];

const StopMarker = React.memo(function StopMarker({ job, index, selected, current, onPress }: {
  job: Job; index: number; selected?: boolean; current?: boolean; onPress?: () => void;
}) {
  const copy = useCollectorText();
  const color = current ? '#C2410C' : index ? '#047857' : '#475569';
  return (
    <Marker
      coordinate={{ latitude: job.latitude, longitude: job.longitude }}
      title={onPress ? undefined : pickupAddress(job)}
      accessibilityLabel={index ? copy('stop', { n: index }) + ', ' + pickupAddress(job) : pickupAddress(job)}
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
});

interface CollectorMapLayerProps {
  onReady: (map: MapView) => void;
  bottomInset: number;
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
  const handlers = React.useRef({ onRouteReady, onRouteMetricsReady, onRouteError });
  React.useLayoutEffect(() => {
    handlers.current = { onRouteReady, onRouteMetricsReady, onRouteError };
  }, [onRouteReady, onRouteMetricsReady, onRouteError]);
  const [coordinates, setCoordinates] = React.useState<Coordinate[]>([]);

  React.useEffect(() => {
    let cancelled = false;

    fetchGreenRoute(origin, stops, apiKey)
      .then((result) => {
        if (cancelled) return;
        setCoordinates(result.coordinates);
        handlers.current.onRouteReady(result.legs);
        handlers.current.onRouteMetricsReady(result.metrics);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Green route alternative failed:', error);
        handlers.current.onRouteError(error);
      });

    return () => {
      cancelled = true;
    };
  // Address and contact lookups can replace job objects without changing the route.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, apiKey]);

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
  onReady,
  bottomInset,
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
  const copy = useCollectorText();
  const mapRef = React.useRef<MapView>(null);
  const [ready, setReady] = React.useState(false);
  // Center the pickup in the visible map even when restoring an arrived stop.
  const arrived = appState === 'arrived';
  const guiding = appState === 'driving' && navigationMode === 'internal';
  const latitude = activeJob?.latitude;
  const longitude = activeJob?.longitude;
  const focusPickup = React.useCallback(() => {
    if (ready && arrived && latitude != null && longitude != null) {
      mapRef.current?.animateCamera({ center: { latitude, longitude }, pitch: 0, heading: 0, zoom: 18 });
    }
  }, [arrived, latitude, longitude, ready]);
  React.useEffect(() => { focusPickup(); }, [focusPickup, arrivalHeight]);

  const routeStops = React.useMemo(
    () => selectPaidRouteStops(appState, showFullQueueRoute, activeJob, activeQueue)
      .map((job) => ({ latitude: job.latitude, longitude: job.longitude })),
    [showFullQueueRoute, appState, activeQueue, activeJob]
  );
  const routeKey = React.useMemo(() => [
    activeJob?.id || 'route',
    retry,
    JSON.stringify(routeStops),
    algorithmMode,
    routeOrigin.latitude.toFixed(5),
    routeOrigin.longitude.toFixed(5),
    showFullQueueRoute && appState === 'navigating'
      ? activeQueue.map((job: Job) => job.id).join('-')
      : 'active-leg',
  ].join(':'), [activeJob?.id, retry, routeStops, algorithmMode, routeOrigin, showFullQueueRoute, appState, activeQueue]);

  const press = React.useRef(onMarkerPress);
  React.useLayoutEffect(() => { press.current = onMarkerPress; }, [onMarkerPress]);
  const markers = React.useMemo(() => {
    if (appState === 'request_received') {
      const order = new Map(activeQueue.map((job, index) => [job.id, index + 1]));
      return availableJobs.map(job => (
        <StopMarker key={job.id} job={job} selected={activeJob?.id === job.id} index={order.get(job.id) ?? 0}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            press.current(job);
          }} />
      ));
    }
    if (appState !== 'navigating' && appState !== 'driving' && !arrived) return null;
    return activeQueue.map((job, index) => (
      <StopMarker key={job.id} job={job} index={completedStops + index + 1} current={activeJob?.id === job.id} />
    ));
  }, [appState, activeJob?.id, availableJobs, activeQueue, completedStops, arrived]);

  const latestKey = React.useRef(routeKey);
  React.useEffect(() => {
    latestKey.current = routeKey;
    return () => { latestKey.current = ''; };
  }, [routeKey]);
  return (
    <MapView
      ref={mapRef}
      style={[styles.map, { bottom: arrived ? arrivalHeight : appState === 'request_received' || appState === 'navigating' ? Math.min(panelHeight, height * 0.72) : 0 }]}
      onPanDrag={guiding ? onPan : undefined}
      onRegionChangeStart={(_, details) => { if (guiding && details.isGesture) onPan(); }}
      onMapReady={() => {
        if (!mapRef.current) return;
        setReady(true);
        onReady(mapRef.current);
      }}
      mapType={guiding ? 'standard' : mapType}
      customMapStyle={guiding ? lightGuidanceStyle : []}
      showsBuildings={!guiding}
      provider={PROVIDER_GOOGLE}
      initialRegion={region}
      showsUserLocation={permission && !activeJob && appState !== 'request_received'}
      showsCompass={false}
      showsMyLocationButton={false}
      // Keep the camera still when a marker is tapped so the next marker stays where it was.
      moveOnMarkerPress={false}
      // Android applies changed padding synchronously, before GoogleMap exists on cold restore.
      mapPadding={ready && guiding
        ? { top: height * 0.36, bottom: bottomInset + 92, left: 0, right: 0 }
        : undefined}
    >
      {located && (activeJob || appState === 'request_received') && (
        <Marker coordinate={driverLocation} title={copy('you')} flat rotation={heading} anchor={{ x: 0.5, y: 0.5 }} zIndex={6}>
          <View style={styles.truckIconContainer}><MaterialCommunityIcons name="navigation" size={22} color="#FFF" /></View>
        </Marker>
      )}
      {markers}
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && located && activeJob && algorithmMode === 'green' && routeStops.length > 0 && (
        <GreenRoutePolyline
          key={'green-' + activeJob.id}
          routeKey={routeKey}
          origin={routeOrigin}
          stops={routeStops}
          apiKey={googleMapsApiKey || ""}
          strokeWidth={guiding ? 8 : 5}
          strokeColor={guiding ? '#047857' : '#2E7D32'}
          onRouteReady={onRouteReady}
          onRouteMetricsReady={onRouteMetricsReady}
          onRouteError={onRouteError}
        />
      )}
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && located && activeJob && algorithmMode === 'standard' && (
        <GuardedDirectionsPolyline
          key={'standard-' + activeJob.id}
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
          strokeWidth={guiding ? 8 : 5}
          strokeColor={guiding ? '#1D4ED8' : colors.mapRoute}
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
              }).catch(error => {
                if (latestKey.current === routeKey) onRouteError(error);
              });
            }
          }}
          onError={onRouteError}
        />
      )}
    </MapView>
  );
}
