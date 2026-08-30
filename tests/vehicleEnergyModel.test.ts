import assert from 'node:assert/strict';
import { estimateLegEnergyWh, REFERENCE_VEHICLE } from '../lib/vehicleEnergyModel.ts';

const zero = estimateLegEnergyWh(0, 0, 0);
assert.equal(zero.totalWh, 0);

const flat = estimateLegEnergyWh(10_000, 900, 0);
const uphill = estimateLegEnergyWh(10_000, 900, 100);
assert.ok(uphill.totalWh > flat.totalWh, 'positive elevation gain must increase estimated energy');

const shortRoute = estimateLegEnergyWh(8_000, 720, 0);
const longRoute = estimateLegEnergyWh(12_000, 1080, 0);
assert.ok(longRoute.totalWh > shortRoute.totalWh, 'longer comparable travel must increase estimated energy');

const noAuxiliary = estimateLegEnergyWh(10_000, 900, 0, {
  ...REFERENCE_VEHICLE,
  auxiliaryPowerW: 0,
});
assert.ok(flat.totalWh > noAuxiliary.totalWh, 'auxiliary load must contribute positive energy');

assert.ok(flat.rollingWh > 0);
assert.ok(flat.aerodynamicWh > 0);
assert.equal(flat.climbingWh, 0);
assert.ok(flat.auxiliaryWh > 0);

console.log('vehicleEnergyModel tests passed');
