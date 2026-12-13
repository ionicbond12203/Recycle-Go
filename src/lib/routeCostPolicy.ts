interface RouteStop {
  latitude: number;
  longitude: number;
}

/**
 * During driving, billable refreshes are always limited to the active leg.
 * A full queue is only eligible while showing an explicitly requested route overview.
 */
export function selectPaidRouteStops<T extends RouteStop>(
  appState: string,
  showFullQueueRoute: boolean,
  activeJob: T | null,
  activeQueue: T[]
): T[] {
  if (appState === 'navigating' && showFullQueueRoute && activeQueue.length > 0) {
    return activeQueue;
  }
  return activeJob ? [activeJob] : [];
}
