import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { View, Text } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import MapViewDirections from 'react-native-maps-directions';
import Animated, {
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated';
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
}: CollectorMapLayerProps) {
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
      {(appState === 'navigating' || appState === 'driving' || appState === 'arrived') && activeJob && (
        <Marker coordinate={{ latitude: activeJob.latitude, longitude: activeJob.longitude }} title="Pickup">
          <View style={styles.jobMarker}><MaterialCommunityIcons name="recycle" size={20} color="#fff" /></View>
        </Marker>
      )}
      {(appState === 'request_received' || appState === 'navigating' || appState === 'driving') && activeJob && (
        <MapViewDirections
          key={activeJob.id || 'route'}
          origin={routeOrigin}
          destination={
            activeQueue.length > 1
              ? { latitude: activeQueue[activeQueue.length - 1].latitude, longitude: activeQueue[activeQueue.length - 1].longitude }
              : { latitude: activeJob.latitude, longitude: activeJob.longitude }
          }
          waypoints={
            activeQueue.length > 1
              ? activeQueue.slice(0, -1).map((j: Job) => ({ latitude: j.latitude, longitude: j.longitude }))
              : undefined
          }
          apikey={googleMapsApiKey || ""}
          strokeWidth={appState === 'driving' && navigationMode === 'internal' ? 8 : 5}
          strokeColor={algorithmMode === 'green' ? '#38761D' : colors.mapRoute}
          mode="DRIVING"
          onReady={(result) => { onRouteReady({ distance: result.distance, duration: result.duration }); }}
        />
      )}
    </MapView>
  );
}
