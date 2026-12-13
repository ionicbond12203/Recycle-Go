import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { receiptPhase, reviewWeight, type WeightPhase } from '../../domain/collector/weightReview';
import { supabase } from '../../lib/supabase';
import { withPickupTimeout } from '../../services/collector/pickupTimeout';
import { resolvePickupWeight, submitPickupWeight } from '../../services/collector/pickupTransactions';
import type { Transaction } from '../../types';

interface UseCollectorTransactionsOptions {
  onConfirmed: (transaction: Transaction) => void;
}

export function useCollectorTransactions({ onConfirmed }: UseCollectorTransactionsOptions) {
  const [isWeightModalOpen, setIsWeightModalOpen] = useState(false);
  const [actualWeight, setActualWeight] = useState('');
  const [phase, setPhase] = useState<WeightPhase>('editing');
  const busy = phase === 'submitting' || phase === 'cancelling';
  const cancellingId = useRef<string | null>(null);
  const [currentTransactionId, setCurrentTransactionId] = useState<string | null>(null);
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const request = useRef<{ id: string; contributorId: string; weight: number } | null>(null);
  const pendingId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const onConfirmedRef = useRef(onConfirmed);

  useEffect(() => {
    onConfirmedRef.current = onConfirmed;
  }, [onConfirmed]);

  const openWeightReview = () => {
    if (inFlight.current || pendingId.current) return;
    setActualWeight('');
    setPhase('editing');
    setIsWeightModalOpen(true);
  };

  const receive = useCallback((receipt: Transaction, submitted?: number) => {
    if (pendingId.current !== receipt.id) return;
    const next = receiptPhase(receipt.status, cancellingId.current === receipt.id, submitted, Number(receipt.weight_kg));
    setPhase(next === 'close' ? 'editing' : next);
    setIsWeightModalOpen(next !== 'close');
    if (receipt.status === 'pending') {
      setActualWeight(String(receipt.weight_kg));
      setCurrentTransactionId(receipt.id);
      return;
    }
    pendingId.current = null;
    request.current = null;
    setCurrentTransactionId(null);
    setActualWeight('');
    if (receipt.status === 'confirmed') onConfirmedRef.current(receipt);
  }, []);

  const restorePending = useCallback((receipt: Transaction) => {
    pendingId.current = receipt.id;
    receive(receipt);
  }, [receive]);

  useEffect(() => {
    if (!currentTransactionId) return;
    let active = true;
    let checking = false;
    const reconcile = async () => {
      if (AppState.currentState !== 'active' || checking || !active || pendingId.current !== currentTransactionId) return;
      checking = true;
      try {
        const { data, error } = await withPickupTimeout(supabase.from('transactions').select('*')
          .eq('id', currentTransactionId).single<Transaction>());
        if (active && !error && data.status !== 'pending') receive(data);
      } catch (error) {
        console.warn('Will retry checking pickup status', error);
      } finally {
        checking = false;
      }
    };
    const initialCheck = setTimeout(reconcile, 1500);
    const channel = supabase.channel('transaction-' + currentTransactionId)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'transactions', filter: 'id=eq.' + currentTransactionId,
      }, payload => {
        if (active) receive(payload.new as Transaction);
      })
      .subscribe(status => { if (status === 'SUBSCRIBED') { clearTimeout(initialCheck); void reconcile(); } });
    const timer = setInterval(reconcile, 15000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void reconcile();
    });
    return () => {
      active = false;
      clearTimeout(initialCheck);
      clearInterval(timer);
      subscription.remove();
      void supabase.removeChannel(channel);
    };
  }, [currentTransactionId, receive]);

  const submitWeight = async (contributorId: string) => {
    if (inFlight.current || pendingId.current) return;
    const { weight, previewOnly } = reviewWeight(actualWeight, contributorId);
    if (weight === null || previewOnly) return;
    inFlight.current = true;
    setPhase('submitting');
    try {
      if (request.current?.contributorId !== contributorId || request.current.weight !== weight) {
        request.current = { id: randomUUID(), contributorId, weight };
      }
      const receipt = await submitPickupWeight(contributorId, weight, request.current.id);
      pendingId.current = receipt.id;
      receive(receipt, weight);
    } catch (error) {
      setPhase(error && typeof error === 'object' && 'code' in error && error.code === 'PGRST202'
        ? 'setupRequired' : 'submitFailed');
    } finally {
      inFlight.current = false;
    }
  };

  const cancelWeightConfirmation = async () => {
    if (inFlight.current || !pendingId.current) return;
    inFlight.current = true;
    const id = pendingId.current;
    cancellingId.current = id;
    setPhase('cancelling');
    try {
      receive(await resolvePickupWeight(id, 'cancel'));
    } catch {
      if (pendingId.current === id) setPhase('cancelFailed');
    } finally {
      cancellingId.current = null;
      inFlight.current = false;
    }
  };

  return {
    isWeightModalOpen, setIsWeightModalOpen, actualWeight, setActualWeight,
    currentTransactionId, lastTransaction, setLastTransaction, restorePending,
    phase, openWeightReview, submitWeight, cancelWeightConfirmation,
    hasPendingWeightConfirmation: busy || !!currentTransactionId,
  };
}
