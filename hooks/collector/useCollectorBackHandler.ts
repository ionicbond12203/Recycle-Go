import { useEffect } from 'react';
import { Alert, BackHandler } from 'react-native';
import type { CollectorAppState, Job } from '../../types';

interface UseCollectorBackHandlerOptions {
  appState: CollectorAppState;
  activeQueueLength: number;
  t: (key: string) => string;
  setAppState: (state: CollectorAppState) => void;
  setAvailableJobs: (jobs: Job[]) => void;
  setActiveJob: (job: Job | null) => void;
}

export function useCollectorBackHandler({
  appState,
  activeQueueLength,
  t,
  setAppState,
  setAvailableJobs,
  setActiveJob,
}: UseCollectorBackHandlerOptions) {
  useEffect(() => {
    const backAction = () => {
      if (appState === 'searching' || appState === 'request_received') {
        setAppState('idle');
        setAvailableJobs([]);
        setActiveJob(null);
        return true;
      }

      if (appState === 'navigating') {
        setAppState('request_received');
        return true;
      }

      if (appState === 'driving' || appState === 'arrived') {
        Alert.alert(
          t('common.wait') || "Active Mission",
          "Please finish or cancel your current job before going back.",
          [{ text: "OK", onPress: () => null }]
        );
        return true;
      }

      return false;
    };

    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      backAction
    );

    return () => backHandler.remove();
  }, [appState, activeQueueLength, setActiveJob, setAppState, setAvailableJobs, t]);
}
