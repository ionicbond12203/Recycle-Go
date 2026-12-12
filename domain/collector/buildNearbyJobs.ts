import { getHaversineDistance } from '../geo/distance.ts';
import type { Job } from '../../types';
import type { Coordinate } from '../../types/collector';

export const PICKUP_RADIUS_METERS = 10_000;

export interface ContributorRow {
  id: string;
  latitude: number;
  longitude: number;
  status: string | null;
  collector_id: string | null;
}

export interface ProfileRow {
  id: string;
  contact_number: string | null;
  full_name: string | null;
  avatar_url: string | null;
}

export interface ScannedMaterialRow {
  contributor_id: string;
  material: string | null;
}

interface BuildNearbyJobsOptions {
  collectorId: string | null;
  origin: Coordinate;
  contributors: ContributorRow[];
  profiles: ProfileRow[];
  materials: ScannedMaterialRow[];
  maxDistanceMeters?: number;
}

export function nearbyRequests(contributors: ContributorRow[], collectorId: string | null, origin: Coordinate) {
  return contributors
    .filter(row => row.id !== collectorId && (
      (row.status === 'active' && row.collector_id === null) ||
      (row.status === 'assigned' && !!collectorId && row.collector_id === collectorId)
    ))
    .map(contributor => ({
      contributor,
      distance: getHaversineDistance(origin.latitude, origin.longitude, contributor.latitude, contributor.longitude),
    }))
    .filter(({ distance }) => distance <= PICKUP_RADIUS_METERS)
    .sort((left, right) => left.distance - right.distance);
}

export function buildNearbyJobs({
  collectorId,
  origin,
  contributors,
  profiles,
  materials,
  maxDistanceMeters = PICKUP_RADIUS_METERS,
}: BuildNearbyJobsOptions): Job[] {
  const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
  const materialsByContributor = new Map<string, Set<string>>();

  for (const item of materials) {
    if (!item.material) continue;
    const contributorMaterials = materialsByContributor.get(item.contributor_id) ?? new Set<string>();
    contributorMaterials.add(item.material);
    materialsByContributor.set(item.contributor_id, contributorMaterials);
  }

  return nearbyRequests(contributors, collectorId, origin)
    .filter(({ distance }) => distance <= maxDistanceMeters)
    .map(({ contributor, distance }): Job => {
      const profile = profilesById.get(contributor.id);
      return {
        id: contributor.id,
        latitude: contributor.latitude,
        longitude: contributor.longitude,
        address: 'Tap to view address',
        wasteType: [...(materialsByContributor.get(contributor.id) ?? [])].slice(0, 3),
        status: 'pending',
        distanceLabel: distance > 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`,
        rawDistance: distance,
        phoneNumber: profile?.contact_number ?? '',
        contributorName: profile?.full_name ?? 'Contributor',
        contributorAvatar: profile?.avatar_url ?? '',
      };
    });
}
