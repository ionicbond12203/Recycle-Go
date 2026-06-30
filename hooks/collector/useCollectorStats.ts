import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export function useCollectorStats(collectorId: string | null) {
  const [balance, setBalance] = useState(0);
  const [totalWeight, setTotalWeight] = useState(0);

  useEffect(() => {
    if (!collectorId) return;

    const fetchStats = async () => {
      const { data } = await supabase.from('collectors').select('wallet_balance, total_weight').eq('id', collectorId).single();
      if (data) {
        setBalance(Number(data.wallet_balance || 0));
        setTotalWeight(Number(data.total_weight || 0));
      }
    };

    fetchStats();

    const statsChannel = supabase.channel(`collector-stats-${collectorId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'collectors', filter: `id=eq.${collectorId}` }, (payload) => {
        if (payload.new.wallet_balance !== undefined) setBalance(Number(payload.new.wallet_balance));
        if (payload.new.total_weight !== undefined) setTotalWeight(Number(payload.new.total_weight));
      })
      .subscribe();

    return () => { supabase.removeChannel(statsChannel); };
  }, [collectorId]);

  return { balance, totalWeight };
}
