export interface VehicleEnergyParameters {
  /** Reference vehicle mass including a nominal collection load, in kilograms. */
  massKg: number;
  /** Dimensionless rolling-resistance coefficient. */
  rollingResistanceCoefficient: number;
  /** Product of aerodynamic drag coefficient and frontal area, in m^2. */
  dragAreaM2: number;
  /** Air density in kg/m^3. */
  airDensityKgPerM3: number;
  /** Constant auxiliary electrical/mechanical load while travelling, in watts. */
  auxiliaryPowerW: number;
  /** Effective drivetrain efficiency in the range (0, 1]. */
  drivetrainEfficiency: number;
  /** Gravitational acceleration in m/s^2. */
  gravityMps2: number;
}

/**
 * Reference light-vehicle assumptions used by the research prototype.
 *
 * These values are intentionally explicit and centralized so that a camera-ready
 * experiment can report them and a deployment can calibrate them for a specific
 * collector vehicle. The resulting value is an estimated tractive-energy demand,
 * not a measured fuel-consumption or tailpipe-emissions value.
 */
export const REFERENCE_VEHICLE: Readonly<VehicleEnergyParameters> = Object.freeze({
  massKg: 1500,
  rollingResistanceCoefficient: 0.012,
  dragAreaM2: 0.65,
  airDensityKgPerM3: 1.225,
  auxiliaryPowerW: 1000,
  drivetrainEfficiency: 0.85,
  gravityMps2: 9.80665,
});

export interface EnergyBreakdown {
  rollingWh: number;
  aerodynamicWh: number;
  climbingWh: number;
  auxiliaryWh: number;
  totalWh: number;
  averageSpeedMps: number;
}

function assertFiniteNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a finite non-negative number.`);
  }
}

/**
 * Estimates tractive-energy demand for one road leg.
 *
 * E = [m g Crr d + 1/2 rho CdA v^2 d + m g max(0, Δh)] / η + Paux t
 *
 * Distance and duration come from the road-routing provider. Elevation gain is
 * represented by a positive change between the available elevation samples.
 * The model deliberately avoids claiming measured fuel use or CO2 emissions.
 */
export function estimateLegEnergyWh(
  distanceM: number,
  durationS: number,
  elevationGainM: number,
  parameters: VehicleEnergyParameters = REFERENCE_VEHICLE
): EnergyBreakdown {
  assertFiniteNonNegative('distanceM', distanceM);
  assertFiniteNonNegative('durationS', durationS);
  assertFiniteNonNegative('elevationGainM', elevationGainM);

  if (!(parameters.drivetrainEfficiency > 0 && parameters.drivetrainEfficiency <= 1)) {
    throw new Error('drivetrainEfficiency must be in the range (0, 1].');
  }

  const effectiveDurationS = Math.max(durationS, 1);
  const averageSpeedMps = distanceM / effectiveDurationS;

  const rollingJ =
    parameters.massKg *
    parameters.gravityMps2 *
    parameters.rollingResistanceCoefficient *
    distanceM;

  const aerodynamicJ =
    0.5 *
    parameters.airDensityKgPerM3 *
    parameters.dragAreaM2 *
    averageSpeedMps *
    averageSpeedMps *
    distanceM;

  const climbingJ =
    parameters.massKg *
    parameters.gravityMps2 *
    elevationGainM;

  const drivetrainWh =
    (rollingJ + aerodynamicJ + climbingJ) /
    parameters.drivetrainEfficiency /
    3600;

  const rollingWh = rollingJ / parameters.drivetrainEfficiency / 3600;
  const aerodynamicWh = aerodynamicJ / parameters.drivetrainEfficiency / 3600;
  const climbingWh = climbingJ / parameters.drivetrainEfficiency / 3600;
  const auxiliaryWh = parameters.auxiliaryPowerW * durationS / 3600;

  return {
    rollingWh,
    aerodynamicWh,
    climbingWh,
    auxiliaryWh,
    totalWh: drivetrainWh + auxiliaryWh,
    averageSpeedMps,
  };
}
