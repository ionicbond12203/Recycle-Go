import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { supabase } from '../../lib/supabase';
import type { Transaction } from '../../types';

interface UseCollectorTransactionsOptions {
  onConfirmed: (transaction: Transaction) => void;
}

export function useCollectorTransactions({ onConfirmed }: UseCollectorTransactionsOptions) {
  const [isWeightModalOpen, setIsWeightModalOpen] = useState(false);
  const [actualWeight, setActualWeight] = useState("");
  const [waitingForConfirmation, setWaitingForConfirmation] = useState(false);
  const [currentTransactionId, setCurrentTransactionId] = useState<string | null>(null);
  const [lastTransaction, setLastTransaction] = useState<Transaction | null>(null);
  const hasPendingWeightConfirmation = waitingForConfirmation || !!currentTransactionId;
  const onConfirmedRef = useRef(onConfirmed);

  useEffect(() => {
    onConfirmedRef.current = onConfirmed;
  }, [onConfirmed]);

  useEffect(() => {
    if (!currentTransactionId) return;
    const channel = supabase.channel(`transaction-${currentTransactionId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'transactions', filter: `id=eq.${currentTransactionId}` }, (payload: any) => {
        if (payload.new.status === 'confirmed') {
          setWaitingForConfirmation(false);
          setIsWeightModalOpen(false);
          setCurrentTransactionId(null);
          setActualWeight("");

          Alert.alert("Success!", "Contributor confirmed.");

          onConfirmedRef.current(payload.new as Transaction);
        } else if (payload.new.status === 'rejected') {
          setWaitingForConfirmation(false);
          setCurrentTransactionId(null);
          Alert.alert(
            "Weight Disputed",
            "The contributor rejected the weight. Please re-weigh and resubmit."
          );
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [currentTransactionId]);

  const cancelWeightConfirmation = () => {
    setWaitingForConfirmation(false);
    setCurrentTransactionId(null);
    setIsWeightModalOpen(false);
    setActualWeight("");
  };

  return {
    isWeightModalOpen,
    setIsWeightModalOpen,
    actualWeight,
    setActualWeight,
    waitingForConfirmation,
    setWaitingForConfirmation,
    currentTransactionId,
    setCurrentTransactionId,
    lastTransaction,
    setLastTransaction,
    hasPendingWeightConfirmation,
    cancelWeightConfirmation,
  };
}
