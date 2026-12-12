import { getHaversineDistance } from '../geo/distance.ts';
import type { Coordinate, RouteStep } from '../../types/collector';

// Estimate progress along this step without requesting new directions on each fix.
// Scale its road length by the fraction of straight-line distance still to cover.
export function drivingProgress(steps: RouteStep[], index: number, location: Coordinate) {
  if (!steps[index]) return null;
  const distanceToEnd = (step: RouteStep) => getHaversineDistance(
    location.latitude, location.longitude, step.end_location.lat, step.end_location.lng,
  );
  if (index + 1 < steps.length && distanceToEnd(steps[index]) <= 15) index++;
  const current = steps[index];
  const start = current.start_location;
  const span = start ? getHaversineDistance(start.lat, start.lng, current.end_location.lat, current.end_location.lng) : 0;
  const fraction = Math.min(1, distanceToEnd(current) / Math.max(1, span || current.distance.value));
  const turnMeters = Math.round(current.distance.value * fraction);
  let meters = turnMeters;
  let seconds = (current.duration?.value ?? NaN) * fraction;
  for (const step of steps.slice(index + 1)) {
    meters += step.distance.value;
    seconds += step.duration?.value ?? NaN;
  }
  return { index, turnMeters, distance: meters / 1000, duration: seconds / 60 };
}

export const ARRIVAL_RADIUS_M = 45;
export const MAX_FIX_AGE_MS = 15_000;
const STOP_DURATION_MS = 6_000;
const STOP_RADIUS_M = 4;
const MAX_SAMPLE_GAP_MS = 5_000;

// A fresh fix must place the entire accuracy radius near the pickup.
// 'arrived' unlocks confirmation. It never completes arrival on its own.
export function arrivalSignal(distance: number, accuracy: number | null, ageMs: number, speed: number | null) {
  if (!Number.isFinite(distance) || distance < 0) return 'uncertain';
  if (distance > 150) return 'far';
  if (accuracy == null || !Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 25
    || !Number.isFinite(ageMs) || ageMs < -2000 || ageMs > MAX_FIX_AGE_MS) return 'uncertain';
  if (distance + accuracy > ARRIVAL_RADIUS_M) return 'near';
  return speed == null || (speed >= 0 && speed <= 3) ? 'arrived' : 'moving';
}

type PickupFix = {
  coords: Coordinate & { accuracy: number | null; speed: number | null };
  timestamp: number;
};

export function evaluatePickupArrival(
  pickup: Coordinate, fix: PickupFix, previous: { fix: PickupFix; anchor: PickupFix | null } | null, now: number,
) {
  const { latitude, longitude, accuracy, speed } = fix.coords;
  const distance = getHaversineDistance(latitude, longitude, pickup.latitude, pickup.longitude);
  const status = arrivalSignal(distance, accuracy, now - fix.timestamp, speed);
  if (status !== 'moving') return { status, fix, anchor: null } as const;

  // Some GPS providers keep reporting the last driving speed after stopping.
  // Compare fresh samples to a fixed point so slow drift can't accumulate unnoticed.
  const start = previous?.anchor;
  const anchor = start && fix.timestamp >= previous.fix.timestamp
    && fix.timestamp - previous.fix.timestamp <= MAX_SAMPLE_GAP_MS
    && getHaversineDistance(latitude, longitude, start.coords.latitude, start.coords.longitude) <= STOP_RADIUS_M
    ? start : fix;
  return { status: fix.timestamp - anchor.timestamp >= STOP_DURATION_MS ? 'arrived' : 'moving', fix, anchor } as const;
}

export function validStep(step: RouteStep) {
  return typeof step?.html_instructions === 'string' && Number.isFinite(step.distance?.value)
    && step.distance.value >= 0 && Number.isFinite(step.end_location?.lat) && Number.isFinite(step.end_location?.lng);
}

// GPS course is unreliable while stopped. Face the road ahead until the car moves.
export function stepBearing(step?: RouteStep) {
  const start = step?.start_location;
  if (!start || !step) return null;
  const east = (step.end_location.lng - start.lng) * Math.cos(start.lat * Math.PI / 180);
  const north = step.end_location.lat - start.lat;
  if (!Number.isFinite(east) || !Number.isFinite(north) || (!east && !north)) return null;
  return (Math.atan2(east, north) * 180 / Math.PI + 360) % 360;
}
