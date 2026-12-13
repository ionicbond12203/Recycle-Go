import { arrivalSignal, drivingProgress, evaluatePickupArrival, stepBearing, validStep } from '../src/domain/collector/driving.ts';
import { getIconForManeuver, stripHtml } from '../src/hooks/collector/collectorNavigationHelpers.ts';
import assert from 'node:assert/strict';
import { checkQueueOwnership, orderedStops, remainingTrip, isRoutingTestStop, parsePickupWeight, pickupAddress, pickupName, readPickupRoute, restoreOrder, resumeDriving, routeSelection, stopProgress } from '../src/domain/collector/pickupRoute.ts';
import { receiptPhase, reviewWeight } from '../src/domain/collector/weightReview.ts';
import { withPickupTimeout } from '../src/services/collector/pickupTimeout.ts';

assert.equal(isRoutingTestStop('00000000-0000-4000-8000-0000000000a1'), true);
assert.equal(isRoutingTestStop('test_algo_abc'), true);
assert.equal(isRoutingTestStop('291dfb22-40c3-4fbd-8ad5-3f83018ca082'), false);

assert.equal(pickupName({ contributorName: 'Contributor' }, '贡献者'), '贡献者');
assert.equal(pickupName({ contributorName: ' Mia ' }, 'Contributor'), 'Mia');
assert.equal(pickupAddress({ address: 'Tap to view address', latitude: 2.25, longitude: 102.33 }), '2.25000, 102.33000');
assert.equal(pickupAddress({ address: '  Main St ', latitude: 2.25, longitude: 102.33 }), 'Main St');

assert.equal(stripHtml('Head <b>north</b><div>towards A &amp; B</div>'), 'Head north towards A & B');
assert.equal(getIconForManeuver('uturn-left'), 'arrow-u-left-top');
assert.equal(getIconForManeuver('roundabout-right'), 'rotate-right');
assert.equal(arrivalSignal(15, 6, 100, 1), 'arrived');
assert.equal(arrivalSignal(40, 5, 15_000, 3), 'arrived');
assert.equal(arrivalSignal(40.1, 5, 100, 0), 'near');
assert.equal(arrivalSignal(2, 5, 15_001, 0), 'uncertain');
assert.equal(arrivalSignal(2, 5, -2001, 0), 'uncertain');
assert.equal(arrivalSignal(2, 5, 100, NaN), 'moving');
assert.equal(arrivalSignal(NaN, 5, 100, 0), 'uncertain');
assert.equal(arrivalSignal(15, 6, 100, 10), 'moving');
assert.equal(arrivalSignal(35, 20, 100, null), 'near');
assert.equal(arrivalSignal(140, 5, 100, 0), 'near');
assert.equal(arrivalSignal(160, 5, 100, 0), 'far');
assert.equal(arrivalSignal(1, 3, 60000, 0), 'uncertain');
for (const accuracy of [null, 0, -1, 100, NaN]) {
  assert.equal(arrivalSignal(1, accuracy, 50, 0), 'uncertain');
}

// Android can keep reporting 4.49 m/s at a standstill, even 8 m from the pickup.
const pickup = { latitude: 0, longitude: 0 };
function driverFix(timestamp: number, meters = 8, accuracy = 5, speed = 4.49) {
  return { timestamp, coords: { latitude: meters / 111_195, longitude: 0, accuracy, speed } };
}
const initial = evaluatePickupArrival(pickup, driverFix(0), null, 0);
assert.equal(initial.status, 'moving');
assert.equal(evaluatePickupArrival(pickup, initial.fix, initial, 6000).status, 'moving');
assert.equal(evaluatePickupArrival(pickup, driverFix(6000), initial, 6000).status, 'moving');
const secondFix = evaluatePickupArrival(pickup, driverFix(2000, 9), initial, 2000);
const thirdFix = evaluatePickupArrival(pickup, driverFix(4000), secondFix, 4000);
assert.equal(thirdFix.status, 'moving');
const stopped = evaluatePickupArrival(pickup, driverFix(6000), thirdFix, 6000);
assert.equal(stopped.status, 'arrived');
assert.equal(evaluatePickupArrival(pickup, stopped.fix, stopped, 6500).status, 'arrived');
assert.equal(evaluatePickupArrival(pickup, stopped.fix, stopped, 21001).status, 'uncertain');
assert.equal(evaluatePickupArrival(pickup, driverFix(8000, 16), stopped, 8000).status, 'moving');
assert.equal(evaluatePickupArrival(pickup, driverFix(8000, 41), stopped, 8000).status, 'near');
const inaccurate = evaluatePickupArrival(pickup, driverFix(8000, 8, 30), stopped, 8000);
assert.equal(inaccurate.status, 'uncertain');
assert.equal(evaluatePickupArrival(pickup, driverFix(10000), inaccurate, 10000).status, 'moving');
assert.equal(evaluatePickupArrival(pickup, driverFix(10000, 8, 5, 0), inaccurate, 10000).status, 'arrived');

const steps = [1, 2].map(n => ({
  html_instructions: 'Continue', distance: { text: '120 m', value: 120 }, duration: { value: 60 },
  start_location: { lat: 0, lng: (n - 1) / 1000 }, end_location: { lat: 0, lng: n / 1000 },
}));
const halfway = drivingProgress(steps, 0, { latitude: 0, longitude: 0.0005 })!;
assert.equal(validStep(steps[0]), true);
assert.equal(stepBearing(steps[0]), 90);
assert.equal(stepBearing({ ...steps[0], end_location: { lat: 0, lng: -1 } }), 270);
assert.equal(stepBearing(undefined), null);
assert.equal(validStep({ ...steps[0], end_location: { lat: NaN, lng: 0 } }), false);
assert.equal(validStep(JSON.parse('{}')), false);
assert.equal(halfway.turnMeters, 60);
assert.equal(halfway.distance, 0.18);
assert.ok(Math.abs(halfway.duration - 1.5) < 0.01);
assert.equal(drivingProgress(steps, 0, { latitude: 0, longitude: 0.001 })?.index, 1);
assert.equal(drivingProgress([], 0, { latitude: 0, longitude: 0.001 }), null);

const first = { id: 'a' };
const second = { id: 'b' };
const removed = { id: 'c' };
assert.deepEqual(routeSelection([first, second], removed), [first, second]);
assert.deepEqual(routeSelection([], first), [first]);
assert.deepEqual(routeSelection([], null), []);
assert.deepEqual(stopProgress(0, 0, 0), { current: 1, total: 1 });
assert.deepEqual(stopProgress(2, 3, 5), { current: 3, total: 5 });
assert.deepEqual(stopProgress(2, 2, 5), { current: 3, total: 5 });

const stops = [first, second, removed];
const path = [{ id: 'start' }, removed, second];
assert.deepEqual([first, ...orderedStops(stops.slice(1), path)], [first, removed, second]);
assert.throws(() => orderedStops(stops.slice(1), [first, second, second]));
assert.throws(() => orderedStops(stops.slice(1), [first, second]));
const rows = stops.map(({ id }, index) => ({
  id, status: index ? 'active' : 'assigned', collector_id: index ? null : 'me',
}));
assert.equal(checkQueueOwnership(['a', 'b'], 'me', rows), 'valid');
assert.equal(checkQueueOwnership(['a', 'b'], 'someone', rows), 'lost');
assert.equal(checkQueueOwnership(['a', 'b'], 'me', rows.slice(0, 1)), 'unavailable');
assert.equal(checkQueueOwnership(['a', 'b'], 'me', [rows[0], { ...rows[0], id: 'b' }]), 'assigned');
const legs = stops.map(({ id }, index) => ({ id, distance: index + 1, duration: 2 }));
assert.deepEqual(remainingTrip(['b', 'c'], legs), { distance: 5, duration: 4 });
assert.equal(remainingTrip(['a', 'c'], legs), null);
assert.equal(remainingTrip(['a', 'b'], legs), null);

for (const mode of ['green', 'standard']) {
  const route = {
    ids: ['b', 'c', 'a'], currentId: 'b', transactionId: 'pending-id', arrived: true,
    completed: 1, total: 4, mode, metrics: null, overview: false,
  };
  const saved = readPickupRoute(JSON.stringify(route));
  assert.deepEqual(saved, route);
  const assigned = { ...route, arrived: false, transactionId: null };
  assert.equal(resumeDriving(readPickupRoute(JSON.stringify(assigned)), 'b', false), undefined);
  for (const drivingMode of ['internal', 'external']) {
    const driving = readPickupRoute(JSON.stringify({ ...assigned, drivingMode }));
    assert.equal(resumeDriving(driving, 'b', false), drivingMode);
    assert.equal(resumeDriving(driving, 'a', false), undefined);
    assert.equal(resumeDriving(driving, 'b', true), undefined);
    assert.equal(readPickupRoute(JSON.stringify({ ...route, drivingMode }))?.drivingMode, undefined);
  }
  assert.equal(readPickupRoute(JSON.stringify({ ...assigned, drivingMode: 'unknown' }))?.drivingMode, undefined);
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
assert.deepEqual(reviewWeight('3,20', 'real'), {
  weight: 3.2, commission: '1.60', co2: '1.6', previewOnly: false,
});
assert.equal(reviewWeight('2.55', 'real').commission, '1.275');
assert.equal(reviewWeight('2', 'real').commission, '1.00');
assert.equal(reviewWeight('2', '00000000-0000-4000-8000-0000000000a1').previewOnly, true);
for (const value of ['0', '-5', 'NaN', '5kg', '1.2.3', '999999999']) {
  assert.equal(reviewWeight(value, 'real').weight, null);
}
assert.equal(receiptPhase('pending', false, 3, 3), 'waiting');
assert.equal(receiptPhase('pending', false, 3, 4), 'existingWeight');
assert.equal(receiptPhase('pending', false), 'waiting');
assert.equal(receiptPhase('rejected', false), 'rejected');
assert.equal(receiptPhase('rejected', true), 'close');
assert.equal(receiptPhase('confirmed', true), 'close');
await assert.rejects(withPickupTimeout(new Promise(() => {}), 5), /timed out/);
assert.equal(await withPickupTimeout(Promise.resolve('retry')), 'retry');
console.log('Collector route recovery, progress, weight and timeout tests passed');
