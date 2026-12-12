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

// A single fresh, slow fix must place the entire accuracy radius near the pickup.
// Ambiguous fixes leave the manual arrival control available.
export function arrivalSignal(distance: number, accuracy: number | null, ageMs: number, speed: number | null) {
  if (distance > 150 || !Number.isFinite(distance)) return 'far';
  if (accuracy == null || !Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 25
    || !Number.isFinite(ageMs) || ageMs < -2000 || ageMs > 15000) return 'uncertain';
  if (distance + accuracy <= 45 && (speed == null || speed <= 3)) return 'arrived';
  return 'near';
}
