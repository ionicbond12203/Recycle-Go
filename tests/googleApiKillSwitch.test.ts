function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

process.env.EXPO_PUBLIC_ENABLE_BILLABLE_GOOGLE_APIS = 'false';
const guardModule = await import('../src/lib/googleApiCostGuard.ts');
let fetchCount = 0;
guardModule.setBillableGoogleFetchForTests((async () => {
  fetchCount += 1;
  return { json: async () => ({ status: 'OK' }) } as Response;
}) as typeof fetch);

let blocked = false;
try {
  await guardModule.fetchGoogleDirections({
    origin: { latitude: 3.1, longitude: 101.6 },
    destination: { latitude: 3.2, longitude: 101.7 },
  }, 'offline-test-key');
} catch (error) {
  blocked = error instanceof guardModule.BillableApiLimitError;
}

assert(blocked, 'disabled kill switch must reject the request');
assert(fetchCount === 0, 'disabled kill switch must not call fetch');
console.log('googleApiCostGuard kill-switch offline test passed');

