import { buildNearbyJobs } from '../domain/collector/buildNearbyJobs.ts';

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

console.log('collector job mapper offline tests passed');
