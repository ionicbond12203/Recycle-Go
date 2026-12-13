import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildNearbyJobs,
  nearbyRequests,
  PICKUP_RADIUS_METERS,
  type ContributorRow,
  type ProfileRow,
  type ScannedMaterialRow,
} from '../../domain/collector/buildNearbyJobs';
import { supabase } from '../../lib/supabase';
import { checkQueueOwnership, readPickupRoute, restoreOrder } from '../../domain/collector/pickupRoute';
import type { Job, Transaction } from '../../types';
import type { Coordinate } from '../../types/collector';

interface FindNearbyCollectorJobsOptions {
  collectorId: string | null;
  origin: Coordinate;
}

export async function findNearbyCollectorJobs({
  collectorId, origin,
}: FindNearbyCollectorJobsOptions): Promise<Job[]> {
  // Limit the latitude band on the server, then apply the exact circular radius
  // before selecting the nearest 50. An unrelated first page must not hide a pickup.
  const latitudeSpan = PICKUP_RADIUS_METERS / 110_000;
  const rows: ContributorRow[] = [];
  const pageSize = 250;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('contributors')
      .select('id, latitude, longitude, status, collector_id')
      .eq('status', 'active').is('collector_id', null)
      .gte('latitude', origin.latitude - latitudeSpan)
      .lte('latitude', origin.latitude + latitudeSpan)
      .order('id').range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return loadJobs(rows, collectorId, origin, 50);
}

async function loadJobs(
  rows: ContributorRow[], collectorId: string | null, origin: Coordinate, limit = rows.length,
) {
  const contributors = nearbyRequests(rows, collectorId, origin).slice(0, limit).map(row => row.contributor);
  const contributorIds = contributors.map((contributor) => contributor.id);
  if (contributorIds.length === 0) return [];
  const [profilesResult, materialsResult] = await Promise.all([
    supabase.rpc('pickup_contacts', { p_ids: contributorIds }),
    supabase
      .from('scanned_items')
      .select('contributor_id, material')
      .in('contributor_id', contributorIds)
      .is('transaction_id', null),
  ]);

  if (profilesResult.error) throw profilesResult.error;
  if (materialsResult.error) throw materialsResult.error;

  return buildNearbyJobs({
    collectorId,
    origin,
    contributors,
    profiles: (profilesResult.data ?? []) as ProfileRow[],
    materials: (materialsResult.data ?? []) as ScannedMaterialRow[],
  });
}

export async function assignedContact(id: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase.rpc('pickup_contacts', { p_ids: [id] }).maybeSingle<ProfileRow>();
  if (error) throw error;
  return data;
}

export async function verifyQueue(ids: string[], collectorId: string) {
  const { data, error } = await supabase.from('contributors').select('id, status, collector_id').in('id', ids);
  if (error) throw error;
  return checkQueueOwnership(ids, collectorId, data);
}

export async function claimPickup(id: string, collectorId: string) {
  const { data, error } = await supabase.from('contributors')
    .update({ status: 'assigned', collector_id: collectorId })
    .eq('id', id).eq('status', 'active').is('collector_id', null)
    .select('id').maybeSingle();
  if (error) throw error;
  if (data) return true;

  // A previous attempt may have committed even if its response was lost.
  const existing = await supabase.from('contributors').select('id')
    .eq('id', id).eq('status', 'assigned').eq('collector_id', collectorId).maybeSingle();
  if (existing.error) throw existing.error;
  return !!existing.data;
}

export const routeStorageKey = (collectorId: string) => 'collector-route:v1:' + collectorId;

export class AssignmentOutsideRadius extends Error {}

export async function recoverPickupRoute(collectorId: string, locate: () => Promise<Coordinate>) {
  const saved = readPickupRoute(await AsyncStorage.getItem(routeStorageKey(collectorId)));
  const assigned = await supabase.from('contributors').select('id, latitude, longitude, status, collector_id')
    .eq('status', 'assigned').eq('collector_id', collectorId);
  if (assigned.error) throw assigned.error;
  let current: ContributorRow | undefined = assigned.data.find(row => row.id === saved?.currentId) ?? assigned.data[0];
  const ids = saved?.ids ?? [];
  const rows: ContributorRow[] = [...assigned.data];
  if (ids.length) {
    const queued = await supabase.from('contributors').select('id, latitude, longitude, status, collector_id')
      .in('id', ids).eq('status', 'active').is('collector_id', null);
    if (queued.error) throw queued.error;
    rows.push(...queued.data);
  }
  let receipt: Transaction | null = null;
  if (current) {
    const result = await supabase.from('transactions').select('*').eq('collector_id', collectorId)
      .eq('contributor_id', current.id).eq('status', 'pending')
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(1).maybeSingle<Transaction>();
    if (result.error) throw result.error;
    receipt = result.data;
  }

  // Confirmation can arrive while the app is closed or between the two reads.
  if (!receipt && saved?.transactionId && (!current || current.id === saved.currentId)) {
    const result = await supabase.from('transactions').select('*').eq('collector_id', collectorId)
      .eq('id', saved.transactionId).maybeSingle<Transaction>();
    if (result.error) throw result.error;
    if (result.data?.status === 'confirmed' && result.data.contributor_id === saved.currentId) {
      receipt = result.data;
      current = undefined;
    }
  }
  const justFinished = receipt?.status === 'confirmed';
  const completed = (saved?.completed ?? 0) + (justFinished ? 1 : 0);
  const outstanding = justFinished ? rows.filter(row => row.id !== saved?.currentId) : rows;
  const available = outstanding.length ? await loadJobs(outstanding, collectorId, await locate()) : [];
  // Never discard a live assignment or overwrite its saved transaction while out of range.
  if (current && !available.some(job => job.id === current.id)) {
    throw new AssignmentOutsideRadius('Assigned pickup is outside the search radius.');
  }
  const queue = restoreOrder([...ids, ...assigned.data.map(row => row.id)], available, current?.id ?? null);
  const job = queue.find(item => item.id === current?.id) ?? null;
  const changed = queue.length !== ids.length || queue.some((item, i) => item.id !== ids[i]);
  return {
    queue, job, completed, receipt,
    saved: saved && changed ? { ...saved, legs: [], metrics: null, overview: false } : saved,
    total: Math.max(saved?.total ?? 0, completed + queue.length),
    arrived: !!job && (receipt?.status === 'pending' || (job.id === saved?.currentId && saved.arrived)),
  };
}

export interface PickupItem {
  id: number;
  name: string;
  material: string;
  image_uri: string | null;
  points: number;
  co2_saved: number;
}

export async function loadPickupItems(id: string): Promise<PickupItem[]> {
  const { data, error } = await supabase.from('scanned_items')
    .select('id, name, material, image_uri, points, co2_saved')
    .eq('contributor_id', id).is('transaction_id', null).order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}
