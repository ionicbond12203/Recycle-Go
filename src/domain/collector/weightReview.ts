import { GameMechanics } from '../../constants/GameMechanics.ts';
import { isRoutingTestStop, parsePickupWeight } from './pickupRoute.ts';

export type WeightPhase = 'editing' | 'submitting' | 'waiting' | 'cancelling' | 'rejected'
  | 'submitFailed' | 'cancelFailed' | 'existingWeight' | 'setupRequired';

export function reviewWeight(input: string, contributorId: string) {
  const previewOnly = isRoutingTestStop(contributorId);
  const weight = parsePickupWeight(input);
  // The receipt adds rounded points to a PostgreSQL integer column.
  if (weight === null || Math.round(weight * GameMechanics.POINTS.PER_KG) > 2147483647) {
    return { previewOnly, weight: null, commission: null, co2: null };
  }
  const commission = weight * GameMechanics.COMMISSION.RATE_PER_KG;
  return {
    previewOnly, weight,
    // Postgres stores the unrounded product. Preserve fractional sen.
    commission: Number(commission.toFixed(2)) === commission ? commission.toFixed(2) : String(commission),
    co2: String(weight * GameMechanics.POINTS.CO2_PER_KG),
  };
}

export function receiptPhase(status: 'pending' | 'confirmed' | 'rejected', cancelling: boolean,
  submitted?: number, recorded?: number): WeightPhase | 'close' {
  if (status === 'pending') {
    return submitted !== undefined && submitted !== recorded ? 'existingWeight' : 'waiting';
  }
  return status === 'confirmed' || cancelling ? 'close' : 'rejected';
}
