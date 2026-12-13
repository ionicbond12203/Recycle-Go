import { useCollectorText } from './useCollectorText';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';
import type { PickupRoute } from '../../domain/collector/pickupRoute';
import { AssignmentOutsideRadius, assignedContact, recoverPickupRoute, routeStorageKey } from '../../services/collector/collectorJobsService';
import { withPickupTimeout } from '../../services/collector/pickupTimeout';
import type { Job } from '../../types';
import type { NavigationMode } from '../../types/collector';

interface UseCollectorJobsOptions {
  collectorId: string | null;
  setActiveJob: Dispatch<SetStateAction<Job | null>>;
  setAvailableJobs: Dispatch<SetStateAction<Job[]>>;
  setActiveQueue: Dispatch<SetStateAction<Job[]>>;
  snapshot: PickupRoute;
  onRestore: (route: Awaited<ReturnType<typeof recoverPickupRoute>>) => void;
}

export function useCollectorJobs({
  collectorId, setActiveJob, setAvailableJobs, setActiveQueue, snapshot, onRestore,
}: UseCollectorJobsOptions) {
  const copy = useCollectorText();
  const [restoredId, setRestoredId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [failure, setFailure] = useState<{ id: string; outsideRadius: boolean }>();
  const failed = failure?.id === collectorId;
  const outsideRadius = failed && !!failure?.outsideRadius;
  const restoreRef = useRef(onRestore);
  const writes = useRef(Promise.resolve());
  useEffect(() => { restoreRef.current = onRestore; }, [onRestore]);

  // Phone numbers are only returned once the server has assigned the stop.
  const currentId = snapshot.currentId;
  useEffect(() => {
    if (!collectorId || !currentId) return;
    let live = true;
    void withPickupTimeout(assignedContact(currentId)).then(contact => {
      if (!live || !contact) return;
      setActiveJob(job => job?.id === currentId
        ? { ...job, phoneNumber: contact.contact_number ?? '' }
        : job);
    }).catch(error => console.warn('Pickup contact unavailable', error));
    return () => { live = false; };
  }, [collectorId, currentId, setActiveJob]);

  const resolving = useRef(new Set<string>());
  const resolveAddressForJob = useCallback(async (job: Job) => {
    const key = [job.id, job.latitude, job.longitude].join(':');
    if (resolving.current.has(key)) return;
    resolving.current.add(key);
    try {
      const [item] = await Location.reverseGeocodeAsync({ latitude: job.latitude, longitude: job.longitude });
      if (!item) return;
      const address = [item.street, item.name, item.city].filter(Boolean).join(', ') || 'Unknown Location';
      const update = (entry: Job) => entry.id === job.id && entry.latitude === job.latitude &&
        entry.longitude === job.longitude && entry.address !== address ? { ...entry, address } : entry;
      setAvailableJobs(jobs => jobs.map(update));
      setActiveJob(current => current && update(current));
      setActiveQueue(queue => queue.some(updateJob => updateJob.id === job.id) ? queue.map(update) : queue);
    } catch (error) {
      console.warn('Address unavailable', error);
    } finally {
      resolving.current.delete(key);
    }
  }, [setActiveJob, setActiveQueue, setAvailableJobs]);

  useEffect(() => {
    if (!collectorId) return;
    let active = true;
    withPickupTimeout(writes.current.then(() => recoverPickupRoute(collectorId, async () => {
      const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (Date.now() - fix.timestamp > 15_000) throw new Error('Waiting for a fresh location');
      return fix.coords;
    }))).then(route => {
      if (!active) return;
      setFailure(undefined);
      restoreRef.current(route);
      setRestoredId(collectorId);
      route.queue.forEach(job => void resolveAddressForJob(job));
    }).catch(error => {
      if (!active) return;
      const outsideRadius = error instanceof AssignmentOutsideRadius;
      if (!outsideRadius) console.warn('Unable to restore pickup', error);
      setFailure({ id: collectorId, outsideRadius });
    });
    return () => { active = false; };
  }, [collectorId, resolveAddressForJob, retry]);

  // Never overwrite storage with the first empty render during hydration.
  const ready = !!collectorId && restoredId === collectorId;
  const serialized = snapshot.ids.length ? JSON.stringify(snapshot) : null;
  const persist = useCallback((value: string | null) => {
    if (!collectorId) return;
    const key = routeStorageKey(collectorId);
    writes.current = writes.current.then(() => value
      ? AsyncStorage.setItem(key, value)
      : AsyncStorage.removeItem(key)
    ).catch(() => {
      Alert.alert(copy('storage'), copy('saveError'));
    });
    return writes.current;
  }, [collectorId, copy]);
  useEffect(() => {
    if (ready) void persist(serialized);
  }, [persist, ready, serialized]);

  // Android can suspend the JS thread the moment Maps comes to the foreground.
  const saveBeforeHandoff = (drivingMode: NavigationMode) => {
    if (ready && snapshot.currentId) {
      return persist(JSON.stringify({ ...snapshot, arrived: false, overview: false, drivingMode }));
    }
  };

  const retryRestore = () => {
    setFailure(undefined);
    setRestoredId(null);
    setRetry(n => n + 1);
  };
  return { resolveAddressForJob, ready, failed, outsideRadius, retryRestore, saveBeforeHandoff };
}
