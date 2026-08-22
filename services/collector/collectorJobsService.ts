import {
  buildNearbyJobs,
  type ContributorRow,
  type ProfileRow,
  type ScannedMaterialRow,
} from '../../domain/collector/buildNearbyJobs';
import { supabase } from '../../lib/supabase';
import type { Job } from '../../types';
import type { Coordinate } from '../../types/collector';

interface FindNearbyCollectorJobsOptions {
  collectorId: string | null;
  origin: Coordinate;
  maxDistanceMeters?: number;
}

const DEFAULT_SEARCH_RADIUS_METERS = 10_000;

export async function findNearbyCollectorJobs({
  collectorId,
  origin,
  maxDistanceMeters = DEFAULT_SEARCH_RADIUS_METERS,
}: FindNearbyCollectorJobsOptions): Promise<Job[]> {
  const collectorFilter = collectorId
    ? `status.eq.active,collector_id.eq.${collectorId}`
    : 'status.eq.active';
  const { data, error } = await supabase
    .from('contributors')
    .select('id, latitude, longitude, status, collector_id')
    .or(collectorFilter)
    .limit(50);

  if (error) throw error;

  const contributors = (data ?? []) as ContributorRow[];
  const contributorIds = contributors.map((contributor) => contributor.id);
  if (contributorIds.length === 0) return [];
  const [profilesResult, materialsResult] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, contact_number, full_name, avatar_url')
      .in('id', contributorIds),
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
    maxDistanceMeters,
  });
}
