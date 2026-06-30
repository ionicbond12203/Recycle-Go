import * as Location from 'expo-location';
import { useCallback, useEffect, type Dispatch, type SetStateAction } from 'react';
import { supabase } from '../../lib/supabase';
import type { CollectorAppState, Job } from '../../types';

interface UseCollectorJobsOptions {
  collectorId: string | null;
  setActiveJob: Dispatch<SetStateAction<Job | null>>;
  setAvailableJobs: Dispatch<SetStateAction<Job[]>>;
  setAppState: Dispatch<SetStateAction<CollectorAppState>>;
}

export function useCollectorJobs({
  collectorId,
  setActiveJob,
  setAvailableJobs,
  setAppState,
}: UseCollectorJobsOptions) {
  const resolveAddressForJob = useCallback(async (job: Job) => {
    try {
      const reverseGeocode = await Location.reverseGeocodeAsync({ latitude: job.latitude, longitude: job.longitude });
      if (reverseGeocode.length > 0) {
        const item = reverseGeocode[0];
        const address = `${item.street || ''} ${item.name || ''}, ${item.city || ''}`.replace(/^ , /, '').replace(/, $/, '').trim();
        setAvailableJobs((prev: Job[]) => prev.map((j: Job) => j.id === job.id ? { ...j, address: address || "Unknown Location" } : j));
        setActiveJob((prev: Job | null) => (prev && prev.id === job.id) ? { ...prev, address: address || "Unknown Location" } : prev);
      }
    } catch (e) { console.log(e); }
  }, [setActiveJob, setAvailableJobs]);

  useEffect(() => {
    if (!collectorId) return;

    const recoverSession = async () => {
      console.log("Recovery: Checking for active assigned pickups for:", collectorId);
      const { data: activePickups, error } = await supabase
        .from('contributors')
        .select('*')
        .eq('status', 'assigned')
        .eq('collector_id', collectorId)
        .limit(1);

      if (error) {
        console.log("Recovery check failed:", error.message);
        return;
      }

      if (activePickups && activePickups.length > 0) {
        const c = activePickups[0];
        console.log("Recovery: Found active pickup:", c.id);

        const { data: profile } = await supabase
          .from('profiles')
          .select('contact_number, full_name, avatar_url')
          .eq('id', c.id)
          .single();

        const recoveredJob: Job = {
          id: c.id,
          latitude: c.latitude,
          longitude: c.longitude,
          address: "Pickup Location",
          wasteType: ['Plastic', 'Paper'],
          status: 'assigned',
          distanceLabel: "Continuing...",
          rawDistance: 0,
          phoneNumber: profile?.contact_number || '',
          contributorName: profile?.full_name || 'Contributor',
          contributorAvatar: profile?.avatar_url || ''
        };

        setActiveJob(recoveredJob);
        setAppState('navigating');
        resolveAddressForJob(recoveredJob);
      }
    };
    recoverSession();
  }, [collectorId, resolveAddressForJob, setActiveJob, setAppState]);

  return { resolveAddressForJob };
}
