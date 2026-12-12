import assert from 'node:assert/strict';
import { isRoutingTestStop, parsePickupWeight, readPickupRoute, restoreOrder, routeSelection, stopProgress } from '../domain/collector/pickupRoute.ts';
import { withPickupTimeout } from '../services/collector/pickupTimeout.ts';

assert.equal(isRoutingTestStop('00000000-0000-4000-8000-0000000000a1'), true);
assert.equal(isRoutingTestStop('test_algo_abc'), true);
assert.equal(isRoutingTestStop('291dfb22-40c3-4fbd-8ad5-3f83018ca082'), false);

const first = { id: 'a' };
const second = { id: 'b' };
const removed = { id: 'c' };
assert.deepEqual(routeSelection([first, second], removed), [first, second]);
assert.deepEqual(routeSelection([], first), [first]);
assert.deepEqual(routeSelection([], null), []);
assert.deepEqual(stopProgress(0, 0, 0), { current: 1, total: 1 });
assert.deepEqual(stopProgress(2, 3, 5), { current: 3, total: 5 });
assert.deepEqual(stopProgress(2, 2, 5), { current: 3, total: 5 });

for (const mode of ['green', 'standard']) {
  const route = {
    ids: ['b', 'c', 'a'], currentId: 'b', transactionId: 'pending-id', arrived: true,
    completed: 1, total: 4, mode, metrics: null, overview: false,
  };
  const saved = readPickupRoute(JSON.stringify(route));
  assert.deepEqual(saved, route);
  const note = { ...route, issue: 'absent' };
  assert.deepEqual(readPickupRoute(JSON.stringify(note)), note);
  assert.deepEqual(readPickupRoute(JSON.stringify({ ...route, issue: 'invalid' })), route);
  assert.equal(readPickupRoute(JSON.stringify({ ...note, currentId: null }))?.issue, undefined);
  assert.deepEqual(restoreOrder(saved!.ids, [first, second], saved!.currentId), [second, first]);
}
assert.deepEqual(restoreOrder(['b', 'a', 'b'], [first, second], 'a'), [first, second]);
assert.deepEqual(restoreOrder([], [first], 'a'), [first]);
assert.equal(readPickupRoute('invalid'), null);
assert.equal(readPickupRoute('{"ids":"a"}'), null);

for (const input of ['', '0', '-1', '5kg', 'Infinity', '1.2.3', '1e9', '9'.repeat(400)]) {
  assert.equal(parsePickupWeight(input), null);
}
assert.equal(parsePickupWeight(' 2.50 '), 2.5);
assert.equal(parsePickupWeight('0,25'), 0.25);
assert.equal(parsePickupWeight('.75'), 0.75);
await assert.rejects(withPickupTimeout(new Promise(() => {}), 5), /timed out/);
assert.equal(await withPickupTimeout(Promise.resolve('retry')), 'retry');
console.log('Collector route recovery, progress, weight and timeout tests passed');
