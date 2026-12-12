import { createContext, useContext, useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { watchHistory, watchStats, type CollectorStats } from '../../services/collector/collectorRealtime';
import type { Transaction } from '../../types';

const empty = { balance: 0, totalWeight: 0 };
export const CollectorStatsContext = createContext<CollectorStats>(empty);

// Owned by the tab layout, including when both dashboard screens are mounted.
export function useAccountStats(id?: string) {
  const [snapshot, setSnapshot] = useState<CollectorStats & { id: string }>();
  useEffect(() => {
    if (!id) return;
    return watchStats(id, stats => {
      setSnapshot(prev => prev?.id === id && prev.balance === stats.balance && prev.totalWeight === stats.totalWeight
        ? prev : { ...stats, id });
    });
  }, [id]);
  return snapshot && snapshot.id === id ? snapshot : empty;
}

export function useCollectorStats() {
  return useContext(CollectorStatsContext);
}

export function useConfirmedHistory(id?: string) {
  const focused = useIsFocused();
  const [snapshot, setSnapshot] = useState<{ id: string; rows: Transaction[] }>();
  useEffect(() => {
    if (!id || !focused) return;
    return watchHistory(id, rows => setSnapshot({ id, rows }));
  }, [id, focused]);
  return snapshot && snapshot.id === id ? snapshot.rows : [];
}
