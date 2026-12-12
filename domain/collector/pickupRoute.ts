import type { RouteMetrics } from '../../lib/algorithms';
import type { Job } from '../../types';
import type { AlgorithmMode, NavigationMode } from '../../types/collector';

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
  history?: string[];
  legs?: StoredLeg[];
  metricsScope?: 'plan' | 'tail' | 'leg';
  ids: string[];
  currentId: string | null;
  transactionId: string | null;
  arrived: boolean;
  drivingMode?: NavigationMode;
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
    if (!route.currentId || route.arrived || (route.drivingMode !== 'internal' && route.drivingMode !== 'external')) {
      delete route.drivingMode;
    }
    if (!route.currentId || (route.issue !== 'absent' && route.issue !== 'unreachable')) delete route.issue;
    if (!Array.isArray(route.history) || !route.history.every((label: unknown) => typeof label === 'string')) delete route.history;
    if (!Array.isArray(route.legs) || !route.legs.every((leg: StoredLeg) =>
      leg && typeof leg.id === 'string' && Number.isFinite(leg.distance) && leg.distance >= 0
      && Number.isFinite(leg.duration) && leg.duration >= 0)) delete route.legs;
    const metrics = route.metrics;
    if (metrics && ![metrics.distance, metrics.duration, metrics.elevationGain, metrics.energyScore].every(Number.isFinite)) {
      route.metrics = null;
    }
    return route;
  } catch {
    return null;
  }
}

export function resumeDriving(saved: PickupRoute | null, assignedId: string, arrived: boolean) {
  return !arrived && saved?.currentId === assignedId ? saved.drivingMode : undefined;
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

// Display units are kilometres and minutes. Keep the solver's research metrics separate.
export interface StoredLeg {
  id: string;
  distance: number;
  duration: number;
}

export function remainingTrip(ids: string[], legs: StoredLeg[]) {
  if (!ids.length) return null;
  const start = legs.findIndex(leg => leg.id === ids[0]);
  if (start < 0 || legs.length - start !== ids.length || ids.some((id, i) => legs[start + i].id !== id)) return null;
  return legs.slice(start).reduce((total, leg) => ({
    distance: total.distance + leg.distance, duration: total.duration + leg.duration,
  }), { distance: 0, duration: 0 });
}

export function orderedStops<T extends { id: string }>(stops: T[], path: { id: string | number }[]) {
  const byId = new Map<string | number, T>(stops.map(job => [job.id, job]));
  const ordered = path.slice(1).map(point => byId.get(point.id)).filter((item): item is T => !!item);
  if (path.length !== stops.length + 1 || ordered.length !== stops.length || new Set(ordered).size !== stops.length) {
    throw new Error('Incomplete route');
  }
  return ordered;
}

export function checkQueueOwnership(
  ids: string[], collector: string, rows: { id: string; status: string; collector_id: string | null }[],
) {
  const byId = new Map(rows.map(row => [row.id, row]));
  const current = byId.get(ids[0]);
  if (current?.status !== 'assigned' || current.collector_id !== collector) return 'lost';
  for (const id of ids.slice(1)) {
    const row = byId.get(id);
    if (row?.status === 'assigned' && row.collector_id === collector) return 'assigned';
    if (row?.status !== 'active' || row.collector_id !== null) return 'unavailable';
  }
  return 'valid';
}
