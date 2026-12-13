import {
  ROUTE_REFRESH_DISTANCE_M,
  ROUTE_REFRESH_MAX_INTERVAL_MS,
  ROUTE_REFRESH_MIN_INTERVAL_MS,
} from '../constants/CollectorNavigation';

export function shouldRefreshRoute(elapsedMs: number, movedMeters: number) {
  const movedEnough = movedMeters >= ROUTE_REFRESH_DISTANCE_M;
  const maxAgeReached = elapsedMs >= ROUTE_REFRESH_MAX_INTERVAL_MS && movedMeters > 10;

  return (elapsedMs >= ROUTE_REFRESH_MIN_INTERVAL_MS && movedEnough) || maxAgeReached;
}
