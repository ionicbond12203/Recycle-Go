import { useEffect, useState } from 'react';
import { loadPickupItems, type PickupItem } from '../../services/collector/collectorJobsService';

export function usePickupItems(id?: string) {
  const [snapshot, setSnapshot] = useState<{ id: string; items: PickupItem[]; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  if (snapshot && snapshot.id !== id) setSnapshot(undefined);

  function retry() {
    setSnapshot(undefined);
    setAttempt(n => n + 1);
  }

  useEffect(() => {
    let live = true;
    if (!id) return;
    void loadPickupItems(id).then(items => {
      if (live) setSnapshot({ id, items, failed: false });
    }).catch(() => {
      if (live) setSnapshot({ id, items: [], failed: true });
    });
    return () => { live = false; };
  }, [id, attempt]);

  const current = snapshot?.id === id ? snapshot : undefined;
  return { items: current?.items ?? [], loading: !!id && !current, failed: current?.failed, retry };
}
