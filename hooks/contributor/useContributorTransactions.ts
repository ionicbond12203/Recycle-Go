import type { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { GameMechanics } from '../../constants/GameMechanics';
import { supabase } from '../../lib/supabase';
import type { ContributorStats, ContributorTransaction } from '../../types/contributor';

const TRANSACTION_FALLBACK_POLL_MS = 60_000;
const EMPTY_STATS: ContributorStats = { points: 0, savedCO2: '0kg', recycled: '0' };

interface UseContributorTransactionsOptions {
  cartItemCount: number;
  onActiveStateChange: (active: boolean) => void;
  onAssignmentRecovered: (collectorId: string) => void;
  onVerified: () => void;
  t: (key: string) => string;
  user: User | null;
}

export function useContributorTransactions({
  cartItemCount,
  onActiveStateChange,
  onAssignmentRecovered,
  onVerified,
  t,
  user,
}: UseContributorTransactionsOptions) {
  const [globalStats, setGlobalStats] = useState<ContributorStats>(EMPTY_STATS);
  const [pendingTransaction, setPendingTransaction] = useState<ContributorTransaction | null>(null);
  const [recentTransactions, setRecentTransactions] = useState<ContributorTransaction[]>([]);
  const [historyRefreshVersion, setHistoryRefreshVersion] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);
  const isCompletingRef = useRef(false);

  useEffect(() => {
    if (!user) {
      setGlobalStats(EMPTY_STATS);
      return;
    }
    let active = true;

    const fetchStats = async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('points, total_co2_saved, recycled_items')
        .eq('id', user.id)
        .single();
      if (error) {
        console.error('Error fetching contributor stats:', error);
        return;
      }
      if (active && data) {
        setGlobalStats({
          points: data.points || 0,
          savedCO2: `${Number((Number(data.total_co2_saved) || 0).toFixed(2))}kg`,
          recycled: (data.recycled_items || 0).toString(),
        });
      }
    };

    void fetchStats();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      setRecentTransactions([]);
      return;
    }
    let active = true;

    const fetchHistory = async () => {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .eq('contributor_id', user.id)
        .order('created_at', { ascending: false })
        .limit(3);
      if (error) {
        console.error('Error fetching contributor history:', error);
        return;
      }
      if (active && data) setRecentTransactions(data as ContributorTransaction[]);
    };

    void fetchHistory();
    return () => {
      active = false;
    };
  }, [historyRefreshVersion, user]);

  useEffect(() => {
    if (!user) {
      setPendingTransaction(null);
      return;
    }
    let requestInFlight = false;

    const checkPending = async () => {
      if (isCompletingRef.current || requestInFlight) return;
      requestInFlight = true;
      try {
        const { data, error } = await supabase
          .from('transactions')
          .select('*')
          .eq('contributor_id', user.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) console.error('Error checking pending contributor transaction:', error);

        const nextTransaction = data as ContributorTransaction | null;
        setPendingTransaction((current) => (
          current?.id === nextTransaction?.id
          && current?.status === nextTransaction?.status
          && current?.weight_kg === nextTransaction?.weight_kg
            ? current
            : nextTransaction
        ));

        const { data: contributor, error: contributorError } = await supabase
          .from('contributors')
          .select('status, collector_id')
          .eq('id', user.id)
          .maybeSingle();
        if (contributorError) {
          console.error('Error recovering contributor pickup state:', contributorError);
          return;
        }

        if (contributor?.status === 'active') {
          onActiveStateChange(true);
        } else if (contributor?.status === 'assigned' && contributor.collector_id) {
          onActiveStateChange(true);
          onAssignmentRecovered(contributor.collector_id);
        } else if (contributor?.status !== 'completed') {
          onActiveStateChange(false);
        }
      } finally {
        requestInFlight = false;
      }
    };

    void checkPending();
    const channel = supabase
      .channel(`verifications-${user.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'transactions',
        filter: `contributor_id=eq.${user.id}`,
      }, (payload) => {
        const transaction = payload.new as ContributorTransaction;
        if (transaction.status === 'pending') setPendingTransaction(transaction);
      })
      .subscribe();
    const interval = setInterval(checkPending, TRANSACTION_FALLBACK_POLL_MS);

    return () => {
      clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [onActiveStateChange, onAssignmentRecovered, user]);

  const verifyTransaction = useCallback(async () => {
    if (!user || !pendingTransaction || isCompletingRef.current) return;
    isCompletingRef.current = true;
    setIsVerifying(true);

    try {
      const weight = Number(pendingTransaction.weight_kg);
      const commission = weight * GameMechanics.COMMISSION.RATE_PER_KG;
      const { error } = await supabase
        .from('transactions')
        .update({ status: 'confirmed', commission_amount: commission })
        .eq('id', pendingTransaction.id);
      if (error) throw error;

      const collectorId = pendingTransaction.collector_id;
      if (collectorId) {
        const { data: collectorData } = await supabase
          .from('collectors')
          .select('wallet_balance, total_weight')
          .eq('id', collectorId)
          .single();
        const currentBalance = Number(collectorData?.wallet_balance || 0);
        const currentWeight = Number(collectorData?.total_weight || 0);
        await supabase
          .from('collectors')
          .update({
            wallet_balance: currentBalance + commission,
            total_weight: currentWeight + weight,
          })
          .eq('id', collectorId);
      }

      const earnedPoints = Math.round(weight * GameMechanics.POINTS.PER_KG);
      const earnedCO2 = weight * GameMechanics.POINTS.CO2_PER_KG;
      const { data: updatedItems, error: itemUpdateError } = await supabase
        .from('scanned_items')
        .update({ transaction_id: pendingTransaction.id })
        .eq('contributor_id', user.id)
        .is('transaction_id', null)
        .select();

      let linkedCount = 0;
      if (itemUpdateError) {
        console.error('Failed to link items:', itemUpdateError);
        Alert.alert('Warning', 'Could not link items to transaction history.');
      } else {
        linkedCount = updatedItems?.length || 0;
      }
      const totalItems = linkedCount > 0 ? linkedCount : (cartItemCount || 1);

      const { data: currentData } = await supabase
        .from('profiles')
        .select('points, total_co2_saved, recycled_items')
        .eq('id', user.id)
        .single();
      const currentPoints = currentData?.points || 0;
      const currentCO2 = currentData?.total_co2_saved || 0;
      const currentRecycled = currentData?.recycled_items || 0;
      await supabase
        .from('profiles')
        .update({
          points: currentPoints + earnedPoints,
          total_co2_saved: currentCO2 + earnedCO2,
          recycled_items: currentRecycled + totalItems,
        })
        .eq('id', user.id);

      setGlobalStats((currentStats) => ({
        points: currentStats.points + earnedPoints,
        savedCO2: `${((parseFloat(currentStats.savedCO2) || 0) + earnedCO2).toFixed(2)}kg`,
        recycled: (parseInt(currentStats.recycled, 10) + totalItems).toString(),
      }));
      setPendingTransaction(null);
      onVerified();

      const { error: resetError } = await supabase
        .from('contributors')
        .update({ status: 'idle', collector_id: null })
        .eq('id', user.id);
      if (resetError) console.error('Failed to reset contributor status:', resetError);

      setHistoryRefreshVersion((version) => version + 1);
      Alert.alert(
        t('actions.collectionVerified'),
        t('actions.youEarnedPoints')
          .replace('{points}', earnedPoints.toString())
          .replace('{weight}', weight.toString()),
      );
    } catch (error) {
      console.error('Verification failed:', error);
      Alert.alert(t('actions.error'), t('messages.failConfirm'));
    } finally {
      isCompletingRef.current = false;
      setIsVerifying(false);
    }
  }, [cartItemCount, onVerified, pendingTransaction, t, user]);

  const declineTransaction = useCallback(async () => {
    if (!pendingTransaction || isVerifying) return;
    try {
      const { error } = await supabase
        .from('transactions')
        .update({ status: 'rejected' })
        .eq('id', pendingTransaction.id);
      if (error) throw error;
      setPendingTransaction(null);
      setHistoryRefreshVersion((version) => version + 1);
    } catch (error) {
      console.error('Failed to reject transaction:', error);
      Alert.alert(t('actions.error'), 'Could not decline the transaction. Please try again.');
    }
  }, [isVerifying, pendingTransaction, t]);

  return {
    declineTransaction,
    globalStats,
    isVerifying,
    pendingTransaction,
    recentTransactions,
    verifyTransaction,
  };
}
