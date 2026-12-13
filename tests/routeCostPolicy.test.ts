import { selectPaidRouteStops } from '../src/lib/routeCostPolicy.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

const activeJob = { id: 'active', latitude: 3.1, longitude: 101.6 };
const activeQueue = [
  activeJob,
  { id: 'next', latitude: 3.2, longitude: 101.7 },
  { id: 'last', latitude: 3.3, longitude: 101.8 },
];

const drivingStops = selectPaidRouteStops('driving', true, activeJob, activeQueue);
assert(drivingStops.length === 1, 'Green driving refresh must include only one stop');
assert(drivingStops[0].id === activeJob.id, 'Green driving refresh must target activeJob');
assert(!drivingStops.some((job) => job.id === 'next'), 'Green driving refresh must exclude remaining activeQueue');

const overviewStops = selectPaidRouteStops('navigating', true, activeJob, activeQueue);
assert(overviewStops.length === activeQueue.length, 'explicit route overview may include the full queue');
console.log('routeCostPolicy offline tests passed');

