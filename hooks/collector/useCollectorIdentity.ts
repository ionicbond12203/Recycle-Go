import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

export function useCollectorIdentity(user: User | null) {
  const [guestId, setGuestId] = useState<string | null>(null);
  const id = user?.id;
  useEffect(() => {
    if (id) return;
    let live = true;
    void (async () => {
      const stored = await AsyncStorage.getItem('guest_collector_id');
      if (!live) return;
      const guest = stored ?? 'guest_' + Math.random().toString(36).slice(2, 11);
      if (!stored) await AsyncStorage.setItem('guest_collector_id', guest);
      if (live) setGuestId(guest);
    })().catch(() => {
      if (live) setGuestId('temp_' + Math.random().toString(36).slice(2, 8));
    });
    return () => { live = false; };
  }, [id]);

  return { collectorId: id ?? guestId };
}
