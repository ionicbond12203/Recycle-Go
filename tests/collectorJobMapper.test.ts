import { buildNearbyJobs } from '../src/domain/collector/buildNearbyJobs.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

const jobs = buildNearbyJobs({
  collectorId: 'collector-1',
  origin: { latitude: 3.139, longitude: 101.6869 },
  maxDistanceMeters: 10_000,
  contributors: [
    { id: 'far', latitude: 4.0, longitude: 102.0, status: 'active', collector_id: null },
    { id: 'assigned-other', latitude: 3.14, longitude: 101.687, status: 'assigned', collector_id: 'collector-2' },
    { id: 'near-2', latitude: 3.15, longitude: 101.687, status: 'active', collector_id: null },
    { id: 'near-1', latitude: 3.14, longitude: 101.687, status: 'assigned', collector_id: 'collector-1' },
  ],
  profiles: [
    { id: 'near-1', contact_number: '0123456789', full_name: 'Nearby User', avatar_url: null },
  ],
  materials: [
    { contributor_id: 'near-1', material: 'Plastic' },
    { contributor_id: 'near-1', material: 'Plastic' },
    { contributor_id: 'near-1', material: 'Paper' },
  ],
});

assert(jobs.length === 2, 'only nearby active or currently assigned contributors should remain');
assert(jobs[0].id === 'near-1', 'jobs should be sorted nearest first');
assert(jobs[0].contributorName === 'Nearby User', 'profile fields should be merged');
assert(jobs[0].wasteType.join(',') === 'Plastic,Paper', 'materials should be deduplicated');
assert(jobs[1].contributorName === 'Contributor', 'missing profiles should use safe defaults');

// Generate boundary coordinates using the same spherical Earth radius as the app.
const pointAt = (meters: number) => ({
  id: String(meters), latitude: meters / 6_371_000 * 180 / Math.PI,
  longitude: 0, status: 'active', collector_id: null,
});
const nearby = buildNearbyJobs({
  collectorId: 'collector-1',
  origin: { latitude: 0, longitude: 0 },
  contributors: [
    pointAt(10_001), pointAt(10_000), pointAt(9_999),
    { ...pointAt(1), status: null },
    { ...pointAt(2), status: 'completed' },
    { ...pointAt(3), collector_id: 'someone' },
    { ...pointAt(4), id: 'collector-1' },
    { ...pointAt(12_000), status: 'assigned', collector_id: 'collector-1' },
  ],
  profiles: [], materials: [], maxDistanceMeters: Infinity,
});
assert(nearby.map(item => item.id).join(',') === '9999,10000', 'include the boundary and hide paused, closed, owned and distant requests');

const moved = buildNearbyJobs({
  collectorId: 'collector-1', origin: pointAt(20_000),
  contributors: [pointAt(0), pointAt(21_000)],
  profiles: [], materials: [],
});
assert(moved.length === 1 && moved[0].id === '21000' && Math.abs(moved[0].rawDistance - 1000) < 0.001,
  'recovery uses the Collector location, not the first saved pickup');

console.log('collector job mapper offline tests passed');
