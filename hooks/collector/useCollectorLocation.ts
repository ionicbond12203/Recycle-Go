import * as Location from 'expo-location';
import { useCallback, useEffect, useRef } from 'react';
import { getHaversineDistance } from '../../lib/algorithms';
import type { CollectorAppState } from '../../types';
import { supabase } from '../../lib/supabase';

interface UseCollectorLocationOptions {
  collectorId: string | null;
  appState: CollectorAppState;
}

const IDLE_LOCATION_CHECK_INTERVAL_MS = 60_000;
const IDLE_LOCATION_MAX_STALENESS_MS = 300_000;
const IDLE_LOCATION_MIN_DISTANCE_M = 50;

export function useCollectorLocation({ collectorId, appState }: UseCollectorLocationOptions) {
  const lastIdleSyncRef = useRef<{ latitude: number; longitude: number; syncedAt: number } | null>(null);
  const updateSupabaseLocation = useCallback(async (lat: number, lng: number) => {
    if (!collectorId) return;
    const { error } = await supabase.from('collectors').upsert({
      id: collectorId,
      latitude: lat,
      longitude: lng,
      updated_at: new Date().toISOString()
    });
    if (error) console.log("Supabase Update Error:", error.message);
  }, [collectorId]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;

    if (appState === 'idle' && collectorId) {
      console.log('Starting idle location sync timer');
      interval = setInterval(async () => {
        try {
          const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          const { latitude, longitude } = location.coords;
          const now = Date.now();
          const previous = lastIdleSyncRef.current;
          const movedMeters = previous
            ? getHaversineDistance(previous.latitude, previous.longitude, latitude, longitude)
            : Number.POSITIVE_INFINITY;
          const isStale = !previous || now - previous.syncedAt >= IDLE_LOCATION_MAX_STALENESS_MS;

          if (movedMeters >= IDLE_LOCATION_MIN_DISTANCE_M || isStale) {
            console.log('Idle sync - Current location:', latitude, longitude);
            await updateSupabaseLocation(latitude, longitude);
            lastIdleSyncRef.current = { latitude, longitude, syncedAt: now };
          }
        } catch (e) {
          console.log('Idle sync failed:', e);
        }
      }, IDLE_LOCATION_CHECK_INTERVAL_MS);
    }

    return () => {
      if (interval) {
        console.log('Stopping idle location sync timer');
        clearInterval(interval);
      }
    };
  }, [appState, collectorId, updateSupabaseLocation]);

  return { updateSupabaseLocation };
}
