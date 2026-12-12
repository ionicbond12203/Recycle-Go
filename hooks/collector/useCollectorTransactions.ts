import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { parsePickupWeight } from '../../domain/collector/pickupRoute';
import { supabase } from '../../lib/supabase';
import { withPickupTimeout } from '../../services/collector/pickupTimeout';
import { pickupErrorMessage, resolvePickupWeight, submitPickupWeight } from '../../services/collector/pickupTransactions';
import type { Transaction } from '../../types';

interface UseCollectorTransactionsOptions {
  onConfirmed: (transaction: Transaction) => void;
}

export function useCollectorTransactions({ onConfirmed }: UseCollectorTransactionsOptions) {
  const [isWeightModalOpen, setIsWeightModalOpen] = useState(false);
  const [actualWeight, setActualWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [currentTransactionId, setCurrentTransactionId] = useState<string | null>(null);
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const request = useRef<{ id: string; contributorId: string; weight: number } | null>(null);
  const pendingId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const onConfirmedRef = useRef(onConfirmed);

  useEffect(() => {
    onConfirmedRef.current = onConfirmed;
  }, [onConfirmed]);

  const receive = useCallback((receipt: Transaction, cancelling = false) => {
    if (pendingId.current !== receipt.id) return;
    if (receipt.status === 'pending') {
      setActualWeight(String(receipt.weight_kg));
      setIsWeightModalOpen(true);
      setCurrentTransactionId(receipt.id);
      return;
    }
    pendingId.current = null;
    request.current = null;
    setCurrentTransactionId(null);
    setActualWeight('');
    setIsWeightModalOpen(false);
    if (receipt.status === 'confirmed') {
      onConfirmedRef.current(receipt);
    } else if (!cancelling && !inFlight.current) {
      Alert.alert('Weight not confirmed', 'Please re-weigh and submit again.');
    }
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
      if (checking || !active || pendingId.current !== currentTransactionId) return;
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
    const channel = supabase.channel('transaction-' + currentTransactionId)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'transactions', filter: 'id=eq.' + currentTransactionId,
      }, payload => {
        if (active) receive(payload.new as Transaction);
      })
      .subscribe(status => { if (status === 'SUBSCRIBED') void reconcile(); });
    void reconcile();
    const timer = setInterval(reconcile, 15000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void reconcile();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
      void supabase.removeChannel(channel);
    };
  }, [currentTransactionId, receive]);

  const submitWeight = async (contributorId: string) => {
    if (inFlight.current || pendingId.current) return;
    const weight = parsePickupWeight(actualWeight);
    if (weight === null) {
      Alert.alert('Invalid input', 'Please enter a valid weight in kg.');
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      if (request.current?.contributorId !== contributorId || request.current.weight !== weight) {
        request.current = { id: randomUUID(), contributorId, weight };
      }
      const receipt = await submitPickupWeight(contributorId, weight, request.current.id);
      restorePending(receipt);
      if (receipt.status === 'pending' && Number(receipt.weight_kg) !== weight) {
        Alert.alert('Already submitted', 'Waiting for confirmation of ' + receipt.weight_kg + ' kg.');
      }
      if (receipt.status === 'rejected') Alert.alert('Request closed', 'Please enter the weight again.');
    } catch (error) {
      Alert.alert('Could not verify submission', pickupErrorMessage(error, 'Check your connection and retry the same weight.'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const cancelWeightConfirmation = async () => {
    if (inFlight.current || !pendingId.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      receive(await resolvePickupWeight(pendingId.current, 'cancel'), true);
    } catch (error) {
      Alert.alert('Cancellation not confirmed', pickupErrorMessage(error, 'Check your connection and try again.'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return {
    isWeightModalOpen, setIsWeightModalOpen, actualWeight, setActualWeight,
    currentTransactionId, lastTransaction, setLastTransaction, restorePending,
    busy, submitWeight, cancelWeightConfirmation,
    hasPendingWeightConfirmation: busy || !!currentTransactionId,
  };
}
