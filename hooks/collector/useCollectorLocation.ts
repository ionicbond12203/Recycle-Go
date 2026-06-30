import * as Location from 'expo-location';
import { useCallback, useEffect } from 'react';
import type { CollectorAppState } from '../../types';
import { supabase } from '../../lib/supabase';

interface UseCollectorLocationOptions {
  collectorId: string | null;
  appState: CollectorAppState;
}

export function useCollectorLocation({ collectorId, appState }: UseCollectorLocationOptions) {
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
    let interval: any;

    if (appState === 'idle' && collectorId) {
      console.log('Starting idle location sync timer');
      interval = setInterval(async () => {
        try {
          const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          const { latitude, longitude } = location.coords;
          console.log('Idle sync - Current location:', latitude, longitude);
          await updateSupabaseLocation(latitude, longitude);
        } catch (e) {
          console.log('Idle sync failed:', e);
        }
      }, 30000);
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
