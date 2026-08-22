import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Alert } from 'react-native';

import { supabase } from '../../lib/supabase';
import type { ContributorLocation, ContributorRouteInfo } from '../../types/contributor';
import type { ContributorScreen } from './useContributorTour';

const COLLECTOR_LOCATION_FALLBACK_POLL_MS = 30_000;

interface UseContributorTrackingOptions {
  currentScreen: ContributorScreen;
  deviceId: string | null;
  onCollectionCompleted: () => void;
  setCurrentScreen: Dispatch<SetStateAction<ContributorScreen>>;
  setIsActive: Dispatch<SetStateAction<boolean>>;
}

export function useContributorTracking({
  currentScreen,
  deviceId,
  onCollectionCompleted,
  setCurrentScreen,
  setIsActive,
}: UseContributorTrackingOptions) {
  const [collectorLocation, setCollectorLocation] = useState<ContributorLocation | null>(null);
  const [currentCollectorId, setCurrentCollectorId] = useState<string | null>(null);
  const [collectorPhone, setCollectorPhone] = useState<string | null>(null);
  const [collectorName, setCollectorName] = useState<string | null>(null);
  const [collectorAvatar, setCollectorAvatar] = useState<string | null>(null);
  const [routeInfo, setRouteInfo] = useState<ContributorRouteInfo | null>(null);
  const currentCollectorIdRef = useRef<string | null>(null);
  const currentScreenRef = useRef(currentScreen);

  useEffect(() => {
    currentScreenRef.current = currentScreen;
  }, [currentScreen]);

  const rememberCollector = useCallback((collectorId: string) => {
    currentCollectorIdRef.current = collectorId;
    setCurrentCollectorId(collectorId);
  }, []);

  const recoverAssignedCollector = useCallback((collectorId: string) => {
    if (!currentCollectorIdRef.current) rememberCollector(collectorId);
    setCurrentScreen((screen) => (screen === 'cart' || screen === 'home') ? 'tracking' : screen);
  }, [rememberCollector, setCurrentScreen]);

  const clearTrackingState = useCallback(() => {
    currentCollectorIdRef.current = null;
    setCollectorLocation(null);
    setCurrentCollectorId(null);
    setCollectorPhone(null);
    setCollectorName(null);
    setCollectorAvatar(null);
    setRouteInfo(null);
  }, []);

  useEffect(() => {
    if (!currentCollectorId || currentScreen !== 'tracking') return;
    let requestInFlight = false;
    let active = true;

    const fetchCollectorLocation = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const { data, error } = await supabase
          .from('collectors')
          .select('latitude, longitude')
          .eq('id', currentCollectorId)
          .single();
        if (error) {
          console.error('Error fetching collector location:', error);
          return;
        }
        if (active && data?.latitude != null && data?.longitude != null) {
          setCollectorLocation({ latitude: data.latitude, longitude: data.longitude });
        }
      } finally {
        requestInFlight = false;
      }
    };

    void fetchCollectorLocation();
    const channel = supabase
      .channel(`collector-location-${currentCollectorId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'collectors',
        filter: `id=eq.${currentCollectorId}`,
      }, (payload) => {
        const nextLocation = payload.new as Partial<ContributorLocation>;
        if (nextLocation.latitude != null && nextLocation.longitude != null) {
          setCollectorLocation({
            latitude: nextLocation.latitude,
            longitude: nextLocation.longitude,
          });
        }
      })
      .subscribe();
    const pollInterval = setInterval(fetchCollectorLocation, COLLECTOR_LOCATION_FALLBACK_POLL_MS);

    return () => {
      active = false;
      clearInterval(pollInterval);
      void supabase.removeChannel(channel);
    };
  }, [currentCollectorId, currentScreen]);

  useEffect(() => {
    if (!currentCollectorId) return;
    let active = true;

    const fetchCollectorProfile = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('contact_number, full_name, avatar_url')
        .eq('id', currentCollectorId)
        .single();
      if (error) {
        console.error('Error fetching collector profile:', error);
        return;
      }
      if (!active) return;

      setCollectorPhone(data?.contact_number || null);
      setCollectorName(data?.full_name || 'Assigned Collector');
      setCollectorAvatar(data?.avatar_url || null);
    };

    void fetchCollectorProfile();
    return () => {
      active = false;
    };
  }, [currentCollectorId]);

  useEffect(() => {
    if (!deviceId) return;
    let resetStatusTimer: ReturnType<typeof setTimeout> | null = null;

    const channel = supabase
      .channel(`status-watch-${deviceId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'contributors',
        filter: `id=eq.${deviceId}`,
      }, (payload) => {
        const contributor = payload.new as { status?: string; collector_id?: string | null };
        const assignedCollectorId = contributor.collector_id;

        if (contributor.status === 'assigned' && assignedCollectorId) {
          rememberCollector(assignedCollectorId);
          setCurrentScreen('tracking');
          return;
        }

        if (contributor.status === 'completed') {
          clearTrackingState();
          onCollectionCompleted();
          setIsActive(false);
          setCurrentScreen('home');
          if (resetStatusTimer) clearTimeout(resetStatusTimer);
          resetStatusTimer = setTimeout(async () => {
            const { error } = await supabase
              .from('contributors')
              .update({ status: 'idle', collector_id: null })
              .eq('id', deviceId);
            if (error) console.error('Failed to reset contributor status:', error);
          }, 2_000);
          return;
        }

        if (contributor.status === 'active' && currentScreenRef.current === 'tracking') {
          if (currentCollectorIdRef.current) {
            clearTrackingState();
            setCurrentScreen('cart');
            Alert.alert('Pickup Cancelled', 'The collector is no longer assigned to this session.');
          }
          return;
        }

        if (contributor.status === 'idle') {
          setIsActive(false);
          clearTrackingState();
          setCurrentScreen((screen) => screen === 'tracking' ? 'home' : screen);
        }
      })
      .subscribe();

    return () => {
      if (resetStatusTimer) clearTimeout(resetStatusTimer);
      void supabase.removeChannel(channel);
    };
  }, [clearTrackingState, deviceId, onCollectionCompleted, rememberCollector, setCurrentScreen, setIsActive]);

  return {
    clearTrackingState,
    collectorAvatar,
    collectorLocation,
    collectorName,
    collectorPhone,
    currentCollectorId,
    recoverAssignedCollector,
    rememberCollector,
    routeInfo,
    setRouteInfo,
  };
}
