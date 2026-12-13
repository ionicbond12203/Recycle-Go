import { useCollectorText } from './useCollectorText';
import { useEffect } from 'react';
import { Alert, BackHandler } from 'react-native';
import type { CollectorAppState } from '../../types';

export function useCollectorBackHandler(
  appState: CollectorAppState,
  endSearch: () => void,
) {
  const copy = useCollectorText();
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (appState === 'request_received') {
        endSearch();
        return true;
      }
      if (appState === 'searching') return true;
      if (appState === 'navigating' || appState === 'driving' || appState === 'arrived') {
        Alert.alert(copy('activePickup'), copy('finishRoute'));
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [appState, endSearch, copy]);
}
