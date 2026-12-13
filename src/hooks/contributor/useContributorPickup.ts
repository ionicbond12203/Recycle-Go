import type { User } from '@supabase/supabase-js';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { supabase } from '../../lib/supabase';
import type { ContributorLocation } from '../../types/contributor';

interface UseContributorPickupOptions {
  isGuest: boolean;
  onSignInRequired: () => void;
  t: (key: string) => string;
  user: User | null;
}

export function useContributorPickup({
  isGuest,
  onSignInRequired,
  t,
  user,
}: UseContributorPickupOptions) {
  const [guestDeviceId] = useState(() => `guest_${Date.now()}`);
  const [location, setLocation] = useState<ContributorLocation | null>(null);
  const [isActive, setIsActive] = useState(false);
  const isRequestingPickupRef = useRef(false);

  const deviceId = useMemo(
    () => user?.id ?? (isGuest ? guestDeviceId : null),
    [guestDeviceId, isGuest, user?.id],
  );

  useEffect(() => {
    if (!user && !isGuest) return;
    let cancelled = false;

    const loadLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (!cancelled) {
          setLocation({
            latitude: current.coords.latitude,
            longitude: current.coords.longitude,
          });
        }
      } catch (error) {
        console.error(error);
      }
    };

    void loadLocation();
    return () => {
      cancelled = true;
    };
  }, [isGuest, user]);

  const requestPickup = useCallback(async () => {
    if (isGuest || !user) {
      onSignInRequired();
      return false;
    }
    if (!deviceId) return false;
    if (isRequestingPickupRef.current) return false;

    isRequestingPickupRef.current = true;
    let currentLocation = location;

    if (!currentLocation) {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(t('messages.locationNotFound'), 'Please enable location permissions.');
          return false;
        }
        const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        currentLocation = {
          latitude: current.coords.latitude,
          longitude: current.coords.longitude,
        };
        setLocation(currentLocation);
      } catch (error) {
        console.error('Location fetch error:', error);
        Alert.alert(t('messages.locationNotFound'), t('messages.waitLocation'));
        return false;
      } finally {
        if (!currentLocation) isRequestingPickupRef.current = false;
      }
    }

    if (!currentLocation) {
      isRequestingPickupRef.current = false;
      return false;
    }

    try {
      const request = {
        id: deviceId,
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        status: 'active',
        collector_id: null,
      };
      // A retried request must never overwrite an assignment made in the meantime.
      const inserted = await supabase.from('contributors')
        .upsert(request, { onConflict: 'id', ignoreDuplicates: true }).select('id').maybeSingle();
      if (inserted.error) throw inserted.error;
      if (!inserted.data) {
        const refreshed = await supabase.from('contributors').update(request)
          .eq('id', deviceId).neq('status', 'assigned').select('id').maybeSingle();
        if (refreshed.error) throw refreshed.error;
        if (!refreshed.data) {
          setIsActive(true);
          Alert.alert('Pickup already assigned', 'Your collector is already on this request.');
          return true;
        }
      }

      setIsActive(true);
      Alert.alert(`✅ ${t('actions.requestSent')}`, t('actions.waitingForCollector'));
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      Alert.alert(t('actions.error'), message);
      return false;
    } finally {
      isRequestingPickupRef.current = false;
    }
  }, [deviceId, isGuest, location, onSignInRequired, t, user]);

  return {
    deviceId,
    isActive,
    location,
    requestPickup,
    setIsActive,
  };
}
