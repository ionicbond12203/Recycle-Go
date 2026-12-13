import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { latestQueue } from '../../domain/collector/realtime';
import { getHaversineDistance } from '../../domain/geo/distance';
import { saveCollectorLocation } from '../../services/collector/collectorLocation';
import type { CollectorAppState } from '../../types';
import type { Coordinate } from '../../types/collector';

interface UseCollectorLocationOptions {
  collectorId: string;
  appState: CollectorAppState;
}

const IDLE_LOCATION_CHECK_INTERVAL_MS = 60_000;
const IDLE_LOCATION_MAX_STALENESS_MS = 300_000;
const IDLE_LOCATION_MIN_DISTANCE_M = 50;

function createLocationWriter(collectorId: string) {
  let last: (Coordinate & { syncedAt: number }) | undefined;
  const writer = latestQueue<Coordinate>(async point => {
    try {
      await saveCollectorLocation(collectorId, point);
      last = { ...point, syncedAt: Date.now() };
    } catch (error) {
      console.warn('Collector location sync failed', error);
    }
  });
  return { ...writer, lastSync: () => last };
}

export function useCollectorLocation({ collectorId, appState }: UseCollectorLocationOptions) {
  const writer = useMemo(() => createLocationWriter(collectorId), [collectorId]);

  useEffect(() => () => writer.clear(), [writer]);
  const updateSupabaseLocation = useCallback((latitude: number, longitude: number) =>
    writer.push({ latitude, longitude }), [writer]);

  useEffect(() => {
    if (appState !== 'idle') return;
    let live = true;
    let pending = false;
    const timer = setInterval(async () => {
      if (pending || AppState.currentState !== 'active') return;
      pending = true;
      try {
        const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!live || AppState.currentState !== 'active') return;
        const { latitude, longitude } = coords;
        const previous = writer.lastSync();
        if (!previous || Date.now() - previous.syncedAt >= IDLE_LOCATION_MAX_STALENESS_MS ||
          getHaversineDistance(previous.latitude, previous.longitude, latitude, longitude) >= IDLE_LOCATION_MIN_DISTANCE_M) {
          await updateSupabaseLocation(latitude, longitude);
        }
      } catch (error) {
        if (live) console.warn('Idle location unavailable', error);
      } finally {
        pending = false;
      }
    }, IDLE_LOCATION_CHECK_INTERVAL_MS);

    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [appState, updateSupabaseLocation, writer]);

  return { updateSupabaseLocation };
}
