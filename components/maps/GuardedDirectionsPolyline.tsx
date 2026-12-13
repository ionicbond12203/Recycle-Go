import React from 'react';
import { Polyline } from 'react-native-maps';
import { fetchGoogleDirections, type DirectionsRequest } from '../../lib/googleApiCostGuard';
import { decodePolyline } from '../../lib/greenRouting';
import type { Coordinate } from '../../types/collector';

interface GuardedDirectionsPolylineProps extends DirectionsRequest {
  retry?: number;
  apiKey: string;
  strokeWidth: number;
  strokeColor: string;
  onReady?: (result: { distance: number; duration: number; coordinates: Coordinate[]; response: any }) => void;
  onError?: (error: unknown) => void;
}

export default function GuardedDirectionsPolyline({
  retry,
  origin,
  destination,
  waypoints,
  mode,
  avoidHighways,
  alternatives,
  apiKey,
  strokeWidth,
  strokeColor,
  onReady,
  onError,
}: GuardedDirectionsPolylineProps) {
  const [coordinates, setCoordinates] = React.useState<Coordinate[]>([]);
  const onReadyRef = React.useRef(onReady);
  const onErrorRef = React.useRef(onError);
  React.useLayoutEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onReady, onError]);
  const requestKey = JSON.stringify({ origin, destination, waypoints, mode, avoidHighways, alternatives });

  React.useEffect(() => {
    let cancelled = false;
    fetchGoogleDirections({ origin, destination, waypoints, mode, avoidHighways, alternatives }, apiKey)
      .then((response) => {
        const route = response?.routes?.[0];
        const encoded = route?.overview_polyline?.points;
        if (response?.status !== 'OK' || !encoded) {
          throw new Error(`Directions API error: ${response?.status || 'No route'}`);
        }
        const nextCoordinates = decodePolyline(encoded);
        const totals = (route.legs || []).reduce(
          (sum: { distance: number; duration: number }, leg: any) => ({
            distance: sum.distance + (leg.distance?.value || 0),
            duration: sum.duration + (leg.duration?.value || 0),
          }),
          { distance: 0, duration: 0 }
        );
        if (cancelled) return;
        setCoordinates(nextCoordinates);
        onReadyRef.current?.({
          distance: totals.distance / 1000,
          duration: totals.duration / 60,
          coordinates: nextCoordinates,
          response,
        });
      })
      .catch((error) => {
        if (!cancelled) onErrorRef.current?.(error);
      });

    return () => {
      cancelled = true;
    };
  // The serialized key is intentionally the request identity. Callback identity
  // changes must not create new billable route work.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, apiKey, retry]);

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
