import type { RouteMetrics } from '../../lib/algorithms';
import type { Job } from '../../types';
import type { AlgorithmMode } from '../../types/collector';

// Reserved by seed_test_contributors.mjs for routing tests without Auth accounts.
export function isRoutingTestStop(id: string) {
  return id.startsWith('00000000-0000-4000-8000-') || id.startsWith('test_algo_');
}

export function pickupAddress(job: Pick<Job, 'address' | 'latitude' | 'longitude'>) {
  const address = job.address?.trim();
  return address && address !== 'Tap to view address' && address !== 'Unknown Location'
    ? address
    : `${job.latitude.toFixed(5)}, ${job.longitude.toFixed(5)}`;
}

export function pickupName(job: Pick<Job, 'contributorName'>, fallback: string) {
  const name = job.contributorName?.trim();
  return name && name !== 'Contributor' ? name : fallback;
}

export type PickupIssue = 'absent' | 'unreachable';

export interface PickupRoute {
  issue?: PickupIssue;
  ids: string[];
  currentId: string | null;
  transactionId: string | null;
  arrived: boolean;
  completed: number;
  total: number;
  mode: AlgorithmMode;
  metrics: RouteMetrics | null;
  overview: boolean;
}

export function readPickupRoute(raw: string | null): PickupRoute | null {
  if (!raw) return null;
  try {
    const route = JSON.parse(raw);
    if (!Array.isArray(route?.ids) || !route.ids.every((id: unknown) => typeof id === 'string')
      || !Number.isSafeInteger(route.completed) || route.completed < 0
      || !Number.isSafeInteger(route.total) || route.total < route.completed
      || (route.mode !== 'green' && route.mode !== 'standard')) return null;
    if (route.currentId !== null && !route.ids.includes(route.currentId)) return null;
    if (route.transactionId !== null && typeof route.transactionId !== 'string') return null;
    if (typeof route.arrived !== 'boolean' || typeof route.overview !== 'boolean') return null;
    if (!route.currentId || (route.issue !== 'absent' && route.issue !== 'unreachable')) delete route.issue;
    const metrics = route.metrics;
    if (metrics && ![metrics.distance, metrics.duration, metrics.elevationGain, metrics.energyScore].every(Number.isFinite)) {
      route.metrics = null;
    }
    return route;
  } catch {
    return null;
  }
}

// A marker selection is a preview. Only explicitly queued stops are routed.
export function routeSelection<T>(queue: T[], selected: T | null): T[] {
  if (queue.length) return queue;
  return selected ? [selected] : [];
}

export function restoreOrder<T extends { id: string }>(ids: string[], available: T[], assignedId: string | null) {
  const byId = new Map(available.map(job => [job.id, job]));
  const order = new Set(assignedId ? [assignedId, ...ids] : ids);
  return Array.from(order).flatMap(id => {
    const job = byId.get(id);
    return job ? [job] : [];
  });
}

export function stopProgress(completed: number, remaining: number, originalTotal: number) {
  return {
    current: completed + 1,
    total: Math.max(originalTotal, completed + remaining, completed + 1),
  };
}

export function parsePickupWeight(input: string) {
  const value = input.trim().replace(',', '.');
  const weight = Number(value);
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value) || !Number.isFinite(weight) || weight <= 0) return null;
  return weight;
}
