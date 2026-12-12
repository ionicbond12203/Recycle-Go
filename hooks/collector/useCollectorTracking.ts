import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { setBackgroundCollectorId, startBackgroundLocationTracking, stopBackgroundLocationTracking } from '../../lib/backgroundLocation';
import { withPickupTimeout } from '../../services/collector/pickupTimeout';
import type { CollectorAppState } from '../../types';
import type { NavigationMode } from '../../types/collector';

interface Options {
  collectorId: string;
  jobId?: string;
  state: CollectorAppState;
  mode: NavigationMode;
  onFix: (location: Location.LocationObject, resumed: boolean) => void;
  onFailure: () => void;
}

// Serialize native task changes even across a fast stop/start or a session change.
let backgroundChange = Promise.resolve();
function schedule(change: () => Promise<unknown>) {
  backgroundChange = backgroundChange.then(change).then(() => {}).catch(error => {
    console.warn('Background location unavailable', error);
  });
}

export function useCollectorTracking({ collectorId, jobId, state, mode, onFix, onFailure }: Options) {
  const callbacks = useRef({ onFix, onFailure });
  callbacks.current = { onFix, onFailure };
  const [resuming, setResuming] = useState(false);
  const external = state === 'driving' && mode === 'external';
  useEffect(() => {
    if (!external || !jobId) return;
    let live = true;
    schedule(async () => {
      if (!live) return;
      setBackgroundCollectorId(collectorId);
      await startBackgroundLocationTracking();
    });
    return () => {
      live = false;
      setBackgroundCollectorId(null);
      schedule(stopBackgroundLocationTracking);
    };
  }, [collectorId, external, jobId]);

  // Switching between internal and external guidance uses the same foreground watch.
  useEffect(() => {
    setResuming(false);
    if (!jobId || (state !== 'navigating' && state !== 'driving' && state !== 'arrived')) return;
    let live = true;
    let sequence = 0;
    let watcher: Location.LocationSubscription | undefined;
    const driving = state === 'driving';
    const fail = () => { if (live) callbacks.current.onFailure(); };
    // Foreground updates are still needed after returning from an external app.
    void Location.watchPositionAsync(
      // A stopped driver needs fresh fixes too, including after the speed drops.
      { accuracy: Location.Accuracy.High, distanceInterval: driving ? 0 : 10, timeInterval: 2000 },
      fix => { if (live && AppState.currentState === 'active') callbacks.current.onFix(fix, false); }, fail,
    ).then(sub => {
      if (live) watcher = sub;
      else sub.remove();
    }).catch(fail);

    const listener = driving && AppState.addEventListener('change', next => {
      const token = ++sequence;
      if (next !== 'active') return;
      setResuming(true);
      void withPickupTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), 8000)
        .then(fix => { if (live && token === sequence) callbacks.current.onFix(fix, true); })
        .catch(() => { if (token === sequence) fail(); })
        .finally(() => { if (live && token === sequence) setResuming(false); });
    });
    return () => {
      live = false;
      watcher?.remove();
      if (listener) listener.remove();
    };
  }, [collectorId, jobId, state]);
  return resuming;
}
