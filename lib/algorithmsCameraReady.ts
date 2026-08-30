import { getHaversineDistance } from '../domain/geo/distance';
import { fetchGoogleDistanceMatrix, fetchGoogleElevation } from './googleApiCostGuard';
import { estimateLegEnergyWh } from './vehicleEnergyModel';

export { getHaversineDistance };

export interface Point {
  id: string | number;
  latitude: number;
  longitude: number;
}

export interface RouteMetrics {
  distance: number;
  duration: number;
  elevationGain: number;
  energyScore: number;
  standardEnergy?: number;
  standardDistance?: number;
  standardDuration?: number;
  standardElevationGain?: number;
  mode?: 'standard' | 'green';
  solver?: 'exact' | 'nearest-neighbour-2opt';
}

interface RouteSolution {
  pathIdx: number[];
  totalDist: number;
  totalDur: number;
  totalElevGain: number;
  totalEnergy: number;
  solver: 'exact' | 'nearest-neighbour-2opt';
}

interface MatrixElement {
  status?: string;
  distance?: { value?: number };
  duration?: { value?: number };
  duration_in_traffic?: { value?: number };
}

function getElement(matrix: any, from: number, to: number): MatrixElement | null {
  const element = matrix?.rows?.[from]?.elements?.[to] as MatrixElement | undefined;
  if (!element || element.status !== 'OK') return null;
  if (typeof element.distance?.value !== 'number') return null;
  if (typeof element.duration?.value !== 'number' && typeof element.duration_in_traffic?.value !== 'number') return null;
  return element;
}

function getDurationSeconds(element: MatrixElement): number {
  return element.duration_in_traffic?.value ?? element.duration?.value ?? 0;
}

async function fetchRoadMatrix(points: Point[], apiKey: string): Promise<any> {
  return fetchGoogleDistanceMatrix(points, apiKey);
}

export async function fetchElevations(
  points: Point[],
  apiKey: string
): Promise<Record<string | number, number>> {
  const data = await fetchGoogleElevation(points, apiKey);
  if (data?.status !== 'OK' || !Array.isArray(data.results)) {
    throw new Error(`Elevation API error: ${data?.status || 'No response'}`);
  }

  const elevations: Record<string | number, number> = {};
  points.forEach((point, index) => {
    const value = data.results[index]?.elevation;
    if (typeof value === 'number') elevations[point.id] = value;
  });
  return elevations;
}

export function calculateEnergyCost(
  distanceM: number,
  durationS: number,
  elevationFromM: number,
  elevationToM: number
): number {
  const elevationGainM = Math.max(0, elevationToM - elevationFromM);
  return estimateLegEnergyWh(distanceM, durationS, elevationGainM).totalWh;
}

function calculateLeg(
  matrix: any,
  elevations: Record<string | number, number>,
  allPoints: Point[],
  from: number,
  to: number
) {
  const element = getElement(matrix, from, to);
  if (!element) return null;

  const distance = element.distance!.value!;
  const duration = getDurationSeconds(element);
  const elevationFrom = elevations[allPoints[from].id] ?? 0;
  const elevationTo = elevations[allPoints[to].id] ?? elevationFrom;
  const elevationGain = Math.max(0, elevationTo - elevationFrom);
  const energyWh = estimateLegEnergyWh(distance, duration, elevationGain).totalWh;

  return { distance, duration, elevationGain, energyWh };
}

export function calculatePathMetrics(
  path: number[],
  matrix: any,
  elevations: Record<string | number, number>,
  allPoints: Point[]
): { dist: number; dur: number; elevGain: number; energy: number } {
  let dist = 0;
  let dur = 0;
  let elevGain = 0;
  let energy = 0;

  for (let i = 0; i < path.length - 1; i += 1) {
    const leg = calculateLeg(matrix, elevations, allPoints, path[i], path[i + 1]);
    if (!leg) continue;
    dist += leg.distance;
    dur += leg.duration;
    elevGain += leg.elevationGain;
    energy += leg.energyWh;
  }

  return { dist, dur, elevGain, energy };
}

export function solveExactTSP(
  matrix: any,
  elevations: Record<string | number, number>,
  allPoints: Point[],
  mode: 'standard' | 'green'
): RouteSolution {
  const n = allPoints.length;
  let bestPath: number[] = [];
  let bestCost = Number.POSITIVE_INFINITY;
  let bestMetrics = { dist: 0, dur: 0, elevGain: 0, energy: 0 };

  const unvisited = new Set<number>();
  for (let i = 1; i < n; i += 1) unvisited.add(i);

  function search(path: number[]): void {
    if (unvisited.size === 0) {
      const metrics = calculatePathMetrics(path, matrix, elevations, allPoints);
      const cost = mode === 'green' ? metrics.energy : metrics.dist;
      if (cost < bestCost) {
        bestCost = cost;
        bestPath = [...path];
        bestMetrics = metrics;
      }
      return;
    }

    const current = path[path.length - 1];
    for (const next of [...unvisited]) {
      if (!getElement(matrix, current, next)) continue;
      unvisited.delete(next);
      path.push(next);
      search(path);
      path.pop();
      unvisited.add(next);
    }
  }

  search([0]);

  if (bestPath.length === 0) {
    throw new Error('No complete route could be constructed from the distance matrix.');
  }

  return {
    pathIdx: bestPath,
    totalDist: bestMetrics.dist,
    totalDur: bestMetrics.dur,
    totalElevGain: bestMetrics.elevGain,
    totalEnergy: bestMetrics.energy,
    solver: 'exact',
  };
}

export function optimize2Opt(
  initialPath: number[],
  matrix: any,
  elevations: Record<string | number, number>,
  allPoints: Point[],
  mode: 'standard' | 'green'
): number[] {
  let bestPath = [...initialPath];
  let bestMetrics = calculatePathMetrics(bestPath, matrix, elevations, allPoints);
  let bestCost = mode === 'green' ? bestMetrics.energy : bestMetrics.dist;
  let improved = true;
  let iterations = 0;
  const maxIterations = 200;

  while (improved && iterations < maxIterations) {
    improved = false;
    iterations += 1;

    for (let i = 1; i < bestPath.length - 1; i += 1) {
      for (let j = i + 1; j < bestPath.length; j += 1) {
        const candidate = [
          ...bestPath.slice(0, i),
          ...bestPath.slice(i, j + 1).reverse(),
          ...bestPath.slice(j + 1),
        ];
        const metrics = calculatePathMetrics(candidate, matrix, elevations, allPoints);
        const cost = mode === 'green' ? metrics.energy : metrics.dist;
        if (cost < bestCost) {
          bestPath = candidate;
          bestMetrics = metrics;
          bestCost = cost;
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }

  return bestPath;
}

function solveHeuristicTSP(
  matrix: any,
  elevations: Record<string | number, number>,
  allPoints: Point[],
  mode: 'standard' | 'green'
): RouteSolution {
  const unvisited = [...Array(allPoints.length).keys()].slice(1);
  const initialPath = [0];
  let current = 0;

  while (unvisited.length > 0) {
    let bestNext = -1;
    let bestCost = Number.POSITIVE_INFINITY;

    for (const next of unvisited) {
      const leg = calculateLeg(matrix, elevations, allPoints, current, next);
      if (!leg) continue;
      const cost = mode === 'green' ? leg.energyWh : leg.distance;
      if (cost < bestCost) {
        bestCost = cost;
        bestNext = next;
      }
    }

    if (bestNext < 0) {
      throw new Error(`No reachable unvisited point from matrix index ${current}.`);
    }

    initialPath.push(bestNext);
    unvisited.splice(unvisited.indexOf(bestNext), 1);
    current = bestNext;
  }

  const pathIdx = optimize2Opt(initialPath, matrix, elevations, allPoints, mode);
  const metrics = calculatePathMetrics(pathIdx, matrix, elevations, allPoints);

  return {
    pathIdx,
    totalDist: metrics.dist,
    totalDur: metrics.dur,
    totalElevGain: metrics.elevGain,
    totalEnergy: metrics.energy,
    solver: 'nearest-neighbour-2opt',
  };
}

function solveRouteFromMatrix(
  matrix: any,
  elevations: Record<string | number, number>,
  allPoints: Point[],
  mode: 'standard' | 'green'
): RouteSolution {
  return allPoints.length <= 9
    ? solveExactTSP(matrix, elevations, allPoints, mode)
    : solveHeuristicTSP(matrix, elevations, allPoints, mode);
}

export async function solveRealTSP(
  start: Point,
  destinations: Point[],
  apiKey: string,
  mode: 'standard' | 'green'
): Promise<{ path: Point[]; metrics: RouteMetrics }> {
  if (!apiKey) throw new Error('Google Maps API key is missing');
  if (destinations.length === 0) throw new Error('At least one destination is required to calculate a route');

  const benchmarkStart = Date.now();
  const allPoints = [start, ...destinations];

  const matrixStart = Date.now();
  const matrix = await fetchRoadMatrix(allPoints, apiKey);
  const matrixTime = Date.now() - matrixStart;
  if (matrix?.status !== 'OK' || !Array.isArray(matrix.rows) || matrix.rows.length === 0) {
    throw new Error(`Distance Matrix API error: ${matrix?.status || 'empty response'}`);
  }

  const elevationStart = Date.now();
  const elevations = await fetchElevations(allPoints, apiKey);
  const elevationTime = Date.now() - elevationStart;

  const solveStart = Date.now();
  const solution = solveRouteFromMatrix(matrix, elevations, allPoints, mode);
  const standardSolution = mode === 'green'
    ? solveRouteFromMatrix(matrix, elevations, allPoints, 'standard')
    : solution;
  const solveTime = Date.now() - solveStart;
  const totalTime = Date.now() - benchmarkStart;

  console.log('\n========================================');
  console.log('[ALGO-BENCHMARK] ROUTE OPTIMIZATION RESULTS');
  console.log('========================================');
  console.log(`Mode:              ${mode.toUpperCase()}`);
  console.log(`Destinations:      ${destinations.length}`);
  console.log(`Total nodes:       ${allPoints.length}`);
  console.log(`Solver:            ${solution.solver}`);
  console.log(`Matrix API Time:   ${matrixTime} ms`);
  console.log(`Elevation API:     ${elevationTime} ms`);
  console.log(`TSP Solve Time:    ${solveTime} ms`);
  console.log(`TOTAL Time:        ${totalTime} ms`);
  console.log(`Total Distance:    ${(solution.totalDist / 1000).toFixed(2)} km`);
  console.log(`Total Duration:    ${(solution.totalDur / 60).toFixed(1)} min`);
  console.log(`Elevation Gain:    ${solution.totalElevGain.toFixed(1)} m`);
  console.log(`Estimated Energy:  ${solution.totalEnergy.toFixed(1)} Wh`);
  console.log(`Path:              ${solution.pathIdx.map((index) => allPoints[index].id).join(' -> ')}`);
  console.log('========================================\n');

  return {
    path: solution.pathIdx.map((index) => allPoints[index]),
    metrics: {
      distance: solution.totalDist,
      duration: solution.totalDur,
      elevationGain: solution.totalElevGain,
      energyScore: solution.totalEnergy,
      standardEnergy: standardSolution.totalEnergy,
      standardDistance: standardSolution.totalDist,
      standardDuration: standardSolution.totalDur,
      standardElevationGain: standardSolution.totalElevGain,
      mode,
      solver: solution.solver,
    },
  };
}
