function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

process.env.EXPO_PUBLIC_ENABLE_BILLABLE_GOOGLE_APIS = 'true';
process.env.EXPO_PUBLIC_GOOGLE_DIRECTIONS_REQUESTS_SESSION_LIMIT = '1';

const guardModule = await import('../src/lib/googleApiCostGuard.ts');
const {
  calculateMatrixElements,
  createGoogleApiCostGuard,
  fetchGoogleDirections,
  fetchGoogleDistanceMatrix,
  fetchGoogleElevation,
  getGoogleApiUsageSummary,
  resetGoogleApiCachesForTests,
  setBillableGoogleFetchForTests,
  shouldUseDistanceMatrix,
} = guardModule;

assert(calculateMatrixElements(6, 6) === 36, 'Matrix must count origins x destinations');
assert(calculateMatrixElements(11, 11) === 121, 'Matrix batching must still count all 121 elements');
assert(!shouldUseDistanceMatrix(1), 'a single destination must not use Matrix');

const isolatedGuard = createGoogleApiCostGuard({
  enabled: true,
  limits: { matrix: 5, directions: 2, elevation: 2, vision: 1 },
});
isolatedGuard.reserve('matrix', 4);
let matrixLimitBlocked = false;
try {
  isolatedGuard.reserve('matrix', 2);
} catch (error) {
  matrixLimitBlocked = error instanceof guardModule.BillableApiLimitError;
}
assert(matrixLimitBlocked, 'Matrix limit must be enforced before over-budget work');
assert(isolatedGuard.getUsageSummary().matrixElements === 4, 'blocked Matrix work must not change usage');

resetGoogleApiCachesForTests();
let fetchCount = 0;
let releaseFetch: ((value: Response) => void) | undefined;
setBillableGoogleFetchForTests((() => {
  fetchCount += 1;
  return new Promise<Response>((resolve) => {
    releaseFetch = resolve;
  });
}) as typeof fetch);

const request = {
  origin: { latitude: 3.1, longitude: 101.6 },
  destination: { latitude: 3.2, longitude: 101.7 },
  mode: 'driving',
};
const first = fetchGoogleDirections(request, 'offline-test-key');
const duplicate = fetchGoogleDirections(request, 'offline-test-key');
assert(fetchCount === 1, 'identical in-flight Directions calls must share one fetch');
releaseFetch?.({ json: async () => ({ status: 'OK', routes: [] }) } as Response);
await Promise.all([first, duplicate]);
assert(getGoogleApiUsageSummary().directionsRequests === 1, 'in-flight dedup must consume one request');

await fetchGoogleDirections(request, 'offline-test-key');
assert(fetchCount === 1, 'Directions cache hit must not call fetch');
assert(getGoogleApiUsageSummary().directionsRequests === 1, 'Directions cache hit must not consume usage');

let blockedBeforeFetch = false;
try {
  await fetchGoogleDirections({
    ...request,
    destination: { latitude: 3.3, longitude: 101.8 },
  }, 'offline-test-key');
} catch (error) {
  blockedBeforeFetch = error instanceof guardModule.BillableApiLimitError;
}
assert(blockedBeforeFetch, 'limit must block a new Directions request');
assert(fetchCount === 1, 'limit must block before fetch');

resetGoogleApiCachesForTests();
let elevationFetchCount = 0;
let releaseElevation: ((value: Response) => void) | undefined;
setBillableGoogleFetchForTests((() => {
  elevationFetchCount += 1;
  return new Promise<Response>((resolve) => {
    releaseElevation = resolve;
  });
}) as typeof fetch);
const elevationPoints = [request.origin, request.destination];
const elevationFirst = fetchGoogleElevation(elevationPoints, 'offline-test-key');
const elevationDuplicate = fetchGoogleElevation(elevationPoints, 'offline-test-key');
assert(elevationFetchCount === 1, 'identical in-flight Elevation calls must share one fetch');
releaseElevation?.({
  json: async () => ({ status: 'OK', results: [{ elevation: 10 }, { elevation: 20 }] }),
} as Response);
await Promise.all([elevationFirst, elevationDuplicate]);
await fetchGoogleElevation(elevationPoints, 'offline-test-key');
assert(elevationFetchCount === 1, 'Elevation cache hit must not call fetch');
assert(getGoogleApiUsageSummary().elevationRequests === 1, 'Elevation dedup and cache must consume one request');

resetGoogleApiCachesForTests();
let matrixFetchCount = 0;
setBillableGoogleFetchForTests((async () => {
  matrixFetchCount += 1;
  return {
    json: async () => ({ status: 'OK', rows: [{ elements: [] }, { elements: [] }, { elements: [] }] }),
  } as Response;
}) as typeof fetch);
const matrixPoints = [request.origin, request.destination, { latitude: 3.3, longitude: 101.8 }];
await fetchGoogleDistanceMatrix(matrixPoints, 'offline-test-key');
await fetchGoogleDistanceMatrix(matrixPoints, 'offline-test-key');
assert(matrixFetchCount === 1, 'Matrix cache hit must not call fetch');
assert(getGoogleApiUsageSummary().matrixElements === 9, 'a 3 x 3 Matrix request must consume 9 elements once');

console.log('googleApiCostGuard offline tests passed');
