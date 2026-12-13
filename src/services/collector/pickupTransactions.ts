import { supabase } from '../../lib/supabase';
import type { Transaction } from '../../types';
import { withPickupTimeout } from './pickupTimeout';

export async function submitPickupWeight(contributorId: string, weight: number, transactionId: string) {
  const { data, error } = await withPickupTimeout(supabase.rpc('submit_pickup_weight', {
    p_contributor: contributorId,
    p_weight: weight,
    p_transaction: transactionId,
  }).single<Transaction>());
  if (error) throw error;
  return data;
}

export async function resolvePickupWeight(
  transactionId: string, action: 'confirm' | 'reject' | 'cancel', itemCount = 0,
) {
  const { data, error } = await withPickupTimeout(supabase.rpc('resolve_pickup_weight', {
    p_transaction: transactionId,
    p_action: action,
    p_item_count: itemCount,
  }).single<Transaction>());
  if (error) throw error;
  return data;
}

export function pickupErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'PGRST202') {
    return 'The pickup database update is required. Please contact the administrator.';
  }
  return fallback;
}
