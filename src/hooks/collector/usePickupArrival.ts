import { useCollectorText } from './useCollectorText';
import type { LocationObject } from 'expo-location';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { evaluatePickupArrival, ARRIVAL_RADIUS_M, MAX_FIX_AGE_MS } from '../../domain/collector/driving';
import type { Job } from '../../types';

type Arrival = ReturnType<typeof evaluatePickupArrival>;

export function usePickupArrival(destination: Job | null) {
  const copy = useCollectorText();
  const last = useRef<Arrival | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [status, setStatus] = useState<Arrival['status']>('uncertain');
  const target = destination ? JSON.stringify([destination.id, destination.latitude, destination.longitude]) : '';
  const [previousTarget, setPreviousTarget] = useState(target);
  if (previousTarget !== target) {
    setPreviousTarget(target);
    setStatus('uncertain');
  }

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    last.current = null;
    setStatus('uncertain');
  }, []);

  useLayoutEffect(() => {
    last.current = null;
    if (!destination?.id) return;
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') clear();
    });
    return () => {
      listener.remove();
      clearTimeout(timer.current);
    };
  }, [destination?.id, target, clear]);

  function record(fix: LocationObject) {
    if (!destination || AppState.currentState !== 'active') return;
    clearTimeout(timer.current);
    last.current = evaluatePickupArrival(destination, fix, last.current, Date.now());
    setStatus(last.current.status);
    timer.current = setTimeout(clear, Math.max(0, fix.timestamp + MAX_FIX_AGE_MS - Date.now()));
  }

  // Buttons and delayed assistant actions must re-check the latest fix at press time.
  function canConfirm() {
    return !!destination && AppState.currentState === 'active' && !!last.current
      && evaluatePickupArrival(destination, last.current.fix, last.current, Date.now()).status === 'arrived';
  }

  const hint = status === 'uncertain' ? copy('gpsWait')
    : status === 'moving' ? copy('stopMoving')
    : status === 'near' ? copy('moveCloser')
    : status === 'far' ? copy('within', { m: ARRIVAL_RADIUS_M }) : copy('at');
  return { record, clear, canConfirm, enabled: status === 'arrived', hint };
}
