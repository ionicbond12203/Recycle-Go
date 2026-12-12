import type { LocationObject } from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { arrivalSignal, ARRIVAL_RADIUS_M, MAX_FIX_AGE_MS } from '../../domain/collector/driving';
import { getHaversineDistance } from '../../domain/geo/distance';
import type { Job } from '../../types';

function signal(job: Job, fix: LocationObject) {
  const { latitude, longitude, accuracy, speed } = fix.coords;
  const distance = getHaversineDistance(latitude, longitude, job.latitude, job.longitude);
  return arrivalSignal(distance, accuracy, Date.now() - fix.timestamp, speed);
}

export function usePickupArrival(destination: Job | null) {
  const last = useRef<LocationObject | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [status, setStatus] = useState<ReturnType<typeof signal>>('uncertain');
  const clear = useCallback(() => {
    clearTimeout(timer.current);
    last.current = null;
    setStatus('uncertain');
  }, []);

  useEffect(() => {
    clear();
    if (!destination?.id) return;
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') clear();
    });
    return () => {
      listener.remove();
      clearTimeout(timer.current);
    };
  }, [destination?.id, destination?.latitude, destination?.longitude, clear]);

  function record(fix: LocationObject) {
    if (!destination || AppState.currentState !== 'active') return;
    clearTimeout(timer.current);
    last.current = fix;
    setStatus(signal(destination, fix));
    timer.current = setTimeout(clear, Math.max(0, fix.timestamp + MAX_FIX_AGE_MS - Date.now()));
  }

  // Buttons and delayed assistant actions must re-check the latest fix at press time.
  function canConfirm() {
    return !!destination && AppState.currentState === 'active' && !!last.current
      && signal(destination, last.current) === 'arrived';
  }

  const hint = status === 'uncertain' ? 'Waiting for accurate GPS'
    : status === 'near' ? 'Stop closer to the pickup'
    : status === 'far' ? `Arrive within ${ARRIVAL_RADIUS_M} m` : 'At pickup';
  return { record, clear, canConfirm, enabled: status === 'arrived', hint };
}
