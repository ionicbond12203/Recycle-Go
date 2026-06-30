import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

export function useCollectorIdentity(user: User | null) {
  const [collectorId, setCollectorId] = useState<string | null>(null);

  useEffect(() => {
    const initializeCollectorId = async () => {
      if (user) {
        console.log("Logged-in user detected:", user.id);
        setCollectorId(user.id);
      } else {
        try {
          const storedId = await AsyncStorage.getItem('guest_collector_id');
          console.log("Checking storage for guest ID:", storedId);
          if (storedId) {
            setCollectorId(storedId);
          } else {
            const newId = `guest_${Math.random().toString(36).substring(2, 11)}`;
            console.log("Generating new guest ID:", newId);
            await AsyncStorage.setItem('guest_collector_id', newId);
            setCollectorId(newId);
          }
        } catch (e) {
          console.error("AsyncStorage error:", e);
          setCollectorId(`temp_${Math.random().toString(36).substring(2, 8)}`);
        }
      }
    };
    initializeCollectorId();
  }, [user]);

  return { collectorId, setCollectorId };
}
