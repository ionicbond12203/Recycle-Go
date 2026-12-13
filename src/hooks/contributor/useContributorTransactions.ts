import type { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { GameMechanics } from '../../constants/GameMechanics';
import { pickupErrorMessage, resolvePickupWeight } from '../../services/collector/pickupTransactions';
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
  const [owner, setOwner] = useState(user?.id);
  if (owner !== user?.id) {
    setOwner(user?.id);
    setGlobalStats(EMPTY_STATS);
    setRecentTransactions([]);
    setPendingTransaction(null);
  }

  useEffect(() => {
    if (!user) return;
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
  }, [user, historyRefreshVersion]);

  useEffect(() => {
    if (!user) return;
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
    if (!user) return;
    let active = true;
    let requestInFlight = false;
    let revision = 0;

    const checkPending = async () => {
      if (isCompletingRef.current || requestInFlight) return;
      requestInFlight = true;
      const atStart = revision;
      try {
        const { data, error } = await supabase
          .from('transactions')
          .select('*')
          .eq('contributor_id', user.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!active || atStart !== revision || isCompletingRef.current || error) return;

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
        if (!active || atStart !== revision || isCompletingRef.current) return;
        if (contributorError) {
          console.error('Error recovering contributor pickup state:', contributorError);
          return;
        }

        if (contributor?.status === 'active') {
          onActiveStateChange(true);
        } else if (contributor?.status === 'assigned' && contributor.collector_id) {
          onActiveStateChange(true);
          onAssignmentRecovered(contributor.collector_id);
        } else {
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
        event: '*',
        schema: 'public',
        table: 'transactions',
        filter: `contributor_id=eq.${user.id}`,
      }, (payload) => {
        if (!active) return;
        revision++;
        const transaction = payload.new as ContributorTransaction;
        if (transaction.status === 'pending') {
          setPendingTransaction(transaction);
        } else {
          setPendingTransaction(current => current?.id === transaction.id ? null : current);
          setHistoryRefreshVersion(version => version + 1);
        }
      })
      .subscribe(status => { if (status === 'SUBSCRIBED') void checkPending(); });
    const interval = setInterval(checkPending, TRANSACTION_FALLBACK_POLL_MS);

    return () => {
      active = false;
      clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [onActiveStateChange, onAssignmentRecovered, user]);

  const resolveTransaction = useCallback(async (action: 'confirm' | 'reject') => {
    if (!user || !pendingTransaction || isCompletingRef.current) return;
    isCompletingRef.current = true;
    setIsVerifying(true);
    try {
      const receipt = await resolvePickupWeight(pendingTransaction.id, action, cartItemCount);
      setPendingTransaction(current => current?.id === receipt.id ? null : current);
      setHistoryRefreshVersion(version => version + 1);
      if (receipt.status === 'confirmed') {
        onVerified();
        const weight = Number(receipt.weight_kg);
        Alert.alert(
          t('actions.collectionVerified'),
          t('actions.youEarnedPoints')
            .replace('{points}', String(Math.round(weight * GameMechanics.POINTS.PER_KG)))
            .replace('{weight}', String(weight)),
        );
      } else if (action === 'confirm') {
        Alert.alert('Request closed', 'This weight request is no longer pending.');
      }
    } catch (error) {
      Alert.alert(t('actions.error'), pickupErrorMessage(error, t('messages.failConfirm')));
    } finally {
      isCompletingRef.current = false;
      setIsVerifying(false);
    }
  }, [cartItemCount, onVerified, pendingTransaction, t, user]);

  return {
    declineTransaction: () => resolveTransaction('reject'),
    globalStats,
    isVerifying,
    pendingTransaction,
    recentTransactions,
    verifyTransaction: () => resolveTransaction('confirm'),
  };
}
