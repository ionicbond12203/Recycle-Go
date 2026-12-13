// lib/algorithms.ts

import { fetchGoogleDistanceMatrix, fetchGoogleElevation } from './googleApiCostGuard';
import { getHaversineDistance } from '../domain/geo/distance';

export { getHaversineDistance };

export interface Point {
    id: string | number;
    latitude: number;
    longitude: number;
}

export interface RouteMetrics {
    distance: number; // meters
    duration: number; // seconds
    elevationGain: number; // meters
    energyScore: number; // Custom unit for comparison
    standardEnergy?: number; // The baseline standard mode energy score for comparison
    standardDistance?: number;
    standardDuration?: number;
    standardElevationGain?: number;
    mode?: 'standard' | 'green';
}

/**
 * Calculates the Haversine distance for initial filtering (Free).
 */
/**
 * Fetches real road distance and duration matrix from Google.
 * Automatically batches requests to stay under 100-element API limit.
 * Kept private so billable Matrix calls can only originate from route solving.
 */
async function fetchRoadMatrix(points: Point[], apiKey: string): Promise<any> {
    return fetchGoogleDistanceMatrix(points, apiKey);
}

/**
 * Fetches elevation data for coordinate points from Google.
 */
export async function fetchElevations(points: Point[], apiKey: string): Promise<Record<string, number>> {
    const data = await fetchGoogleElevation(points, apiKey);

    if (data?.status !== 'OK' || !Array.isArray(data.results)) {
        throw new Error(`Elevation API error: ${data?.status || 'No response'}`);
    }

    const elevationMap: Record<string, number> = {};
    points.forEach((p, i) => {
        elevationMap[p.id] = data.results[i]?.elevation;
    });
    return elevationMap;
}

/**
 * Energy-Aware Cost Function
 * This is the "Science" part of your research.
 * Model: E = (Dist * Cr) + (m * g * max(0, DeltaH)) + (Time * P_idle)
 */
export function calculateEnergyCost(dist: number, time: number, elev1: number, elev2: number): number {
    const rollingResistance = dist * 1.0; // Simulated factor
    const elevationPenalty = Math.max(0, elev2 - elev1) * 25.0; // Heavy penalty for uphill
    const idlePenalty = time * 0.5; // Penalty for congestion/time
    return rollingResistance + elevationPenalty + idlePenalty;
}

/**
 * Solves TSP using real road matrix.
 * Mode: 'standard' (Distance) or 'green' (Energy)
 */
/**
 * Exact TSP Solver (Globally Optimal)
 * Explores all permutations via backtracking. Used for small routes (<= 9 points).
 */
export function solveExactTSP(
    matrix: any,
    elevations: Record<string, number>,
    allPoints: Point[],
    mode: 'standard' | 'green'
): { pathIdx: number[], totalDist: number, totalDur: number, totalElevGain: number, totalEnergy: number } {
    const n = allPoints.length;
    let bestPath: number[] = [];
    let bestCost = Infinity;
    let bestDist = 0;
    let bestDur = 0;
    let bestElevGain = 0;
    let bestEnergy = 0;

    function permute(
        path: number[],
        unvisited: Set<number>,
        currentDist: number,
        currentDur: number,
        currentElevGain: number,
        currentEnergy: number
    ) {
        if (unvisited.size === 0) {
            // Compare cost based on mode
            const costToCheck = mode === 'green' ? currentEnergy : currentDist;
            if (costToCheck < bestCost) {
                bestCost = costToCheck;
                bestPath = [...path];
                bestDist = currentDist;
                bestDur = currentDur;
                bestElevGain = currentElevGain;
                bestEnergy = currentEnergy;
            }
            return;
        }

        const currentIdx = path[path.length - 1];
        const nextCandidates = [...unvisited];

        for (const next of nextCandidates) {
            const element = matrix.rows[currentIdx]?.elements?.[next];
            if (!element || element.status !== 'OK' || !element.distance || !element.duration) {
                continue;
            }

            const d = element.distance.value;
            const t = element.duration.value;

            const e1 = elevations[allPoints[currentIdx].id];
            const e2 = elevations[allPoints[next].id];
            const elevGain = (e1 !== undefined && e2 !== undefined) ? Math.max(0, e2 - e1) : 0;
            const stepEnergy = calculateEnergyCost(d, t, e1 || 20, e2 || 20);

            unvisited.delete(next);
            path.push(next);

            permute(
                path,
                unvisited,
                currentDist + d,
                currentDur + t,
                currentElevGain + elevGain,
                currentEnergy + stepEnergy
            );

            path.pop();
            unvisited.add(next);
        }
    }

    const unvisited = new Set<number>();
    for (let i = 1; i < n; i++) {
        unvisited.add(i);
    }

    permute([0], unvisited, 0, 0, 0, 0);

    // If no valid path found, fallback to sequential order
    if (bestPath.length === 0) {
        bestPath = [...Array(n).keys()];
    }

    return {
        pathIdx: bestPath,
        totalDist: bestDist,
        totalDur: bestDur,
        totalElevGain: bestElevGain,
        totalEnergy: bestEnergy
    };
}

/**
 * Calculates metrics (distance, duration, elevation gain, energy score) for a complete path permutation.
 */
export function calculatePathMetrics(
    path: number[],
    matrix: any,
    elevations: Record<string, number>,
    allPoints: Point[]
): { dist: number, dur: number, elevGain: number, energy: number } {
    let dist = 0;
    let dur = 0;
    let elevGain = 0;
    let energy = 0;

    for (let i = 0; i < path.length - 1; i++) {
        const curr = path[i];
        const next = path[i + 1];
        const element = matrix.rows[curr]?.elements?.[next];
        if (element && element.status === 'OK' && element.distance && element.duration) {
            const d = element.distance.value;
            const t = element.duration.value;
            dist += d;
            dur += t;

            const e1 = elevations[allPoints[curr].id];
            const e2 = elevations[allPoints[next].id];
            if (e1 !== undefined && e2 !== undefined) {
                elevGain += Math.max(0, e2 - e1);
            }
            energy += calculateEnergyCost(d, t, e1 || 20, e2 || 20);
        }
    }
    return { dist, dur, elevGain, energy };
}

/**
 * Optimizes an open TSP path starting at index 0 using 2-Opt local search.
 * It swaps subsegments and checks if the total cost is reduced.
 */
export function optimize2Opt(
    initialPath: number[],
    matrix: any,
    elevations: Record<string, number>,
    allPoints: Point[],
    mode: 'standard' | 'green'
): number[] {
    let bestPath = [...initialPath];
    let bestMetrics = calculatePathMetrics(bestPath, matrix, elevations, allPoints);
    let bestCost = mode === 'green' ? bestMetrics.energy : bestMetrics.dist;

    let improved = true;
    let iterations = 0;
    const maxIterations = 200; // Safeguard against infinite loops
    const n = initialPath.length;

    while (improved && iterations < maxIterations) {
        improved = false;
        iterations++;

        // Start from i = 1 because the start point (index 0) must remain fixed
        for (let i = 1; i < n - 1; i++) {
            for (let j = i + 1; j < n; j++) {
                // Generate new path by reversing the subsegment from i to j
                const newPath = [...bestPath];
                let left = i;
                let right = j;
                while (left < right) {
                    const temp = newPath[left];
                    newPath[left] = newPath[right];
                    newPath[right] = temp;
                    left++;
                    right--;
                }

                const metrics = calculatePathMetrics(newPath, matrix, elevations, allPoints);
                const cost = mode === 'green' ? metrics.energy : metrics.dist;

                if (cost < bestCost) {
                    bestPath = newPath;
                    bestCost = cost;
                    improved = true;
                    break; // Restart local search with the new best path
                }
            }
            if (improved) break;
        }
    }
    return bestPath;
}

interface RouteSolution {
    pathIdx: number[];
    totalDist: number;
    totalDur: number;
    totalElevGain: number;
    totalEnergy: number;
}

/**
 * Pure route optimization over data that has already been fetched.
 * Running both standard and green comparisons therefore does not call an API twice.
 */
function solveRouteFromMatrix(
    matrix: any,
    elevations: Record<string, number>,
    allPoints: Point[],
    mode: 'standard' | 'green'
): RouteSolution {
    const n = allPoints.length;

    if (n <= 9) {
        console.log(`[ALGO-DEBUG] Solving TSP exactly using Brute Force for ${n} points...`);
        return solveExactTSP(matrix, elevations, allPoints, mode);
    }

    console.log(`[ALGO-DEBUG] Solving TSP using Nearest Neighbor fallback for ${n} points...`);
    const unvisited = [...Array(n).keys()].slice(1);
    const initialPath = [0];
    let currentIdx = 0;

    while (unvisited.length > 0) {
        let bestNext = -1;
        let bestCost = Infinity;

        for (const next of unvisited) {
            const element = matrix.rows[currentIdx]?.elements?.[next];
            if (!element || element.status !== 'OK' || !element.distance || !element.duration) {
                continue;
            }

            const distance = element.distance.value;
            const duration = element.duration.value;
            const elevationFrom = elevations[allPoints[currentIdx].id] ?? 20;
            const elevationTo = elevations[allPoints[next].id] ?? 20;
            const cost = mode === 'green'
                ? calculateEnergyCost(distance, duration, elevationFrom, elevationTo)
                : distance;

            if (cost < bestCost) {
                bestCost = cost;
                bestNext = next;
            }
        }

        if (bestNext === -1) {
            console.warn(`[ALGO-DEBUG] No reachable point from index ${currentIdx}, stopping NN search`);
            break;
        }

        initialPath.push(bestNext);
        unvisited.splice(unvisited.indexOf(bestNext), 1);
        currentIdx = bestNext;
    }

    console.log(`[ALGO-DEBUG] Applying 2-Opt optimization to initial NN path of length ${initialPath.length}...`);
    const pathIdx = optimize2Opt(initialPath, matrix, elevations, allPoints, mode);
    const metrics = calculatePathMetrics(pathIdx, matrix, elevations, allPoints);

    return {
        pathIdx,
        totalDist: metrics.dist,
        totalDur: metrics.dur,
        totalElevGain: metrics.elevGain,
        totalEnergy: metrics.energy,
    };
}

/**
 * Solves TSP using real road matrix.
 * Mode: 'standard' (Distance) or 'green' (Energy)
 */
export async function solveRealTSP(
    start: Point,
    destinations: Point[],
    apiKey: string,
    mode: 'standard' | 'green'
): Promise<{ path: Point[], metrics: RouteMetrics }> {
    if (!apiKey) {
        throw new Error('Google Maps API key is missing');
    }
    if (destinations.length === 0) {
        throw new Error('At least one destination is required to calculate a route');
    }

    // ======= FYP BENCHMARK: Start Timer =======
    const benchmarkStart = Date.now();

    const allPoints = [start, ...destinations];

    const matrixStart = Date.now();
    const matrix = await fetchRoadMatrix(allPoints, apiKey);
    const matrixTime = Date.now() - matrixStart;

    // ======= Validate API Response =======
    console.log('[ALGO-DEBUG] Matrix API status:', matrix?.status);
    if (matrix?.status !== 'OK') {
        console.error('[ALGO-DEBUG] Matrix API error:', JSON.stringify(matrix?.error_message || matrix?.status));
        throw new Error(`Distance Matrix API error: ${matrix?.status || 'No response'}`);
    }
    if (!matrix.rows || matrix.rows.length === 0) {
        console.error('[ALGO-DEBUG] Matrix has no rows!');
        throw new Error('Distance Matrix returned empty rows');
    }

    // Log element statuses for debugging
    for (let r = 0; r < matrix.rows.length; r++) {
        const statuses = matrix.rows[r].elements.map((e: any) => e.status);
        console.log(`[ALGO-DEBUG] Row ${r} element statuses:`, statuses.join(', '));
    }

    const elevStart = Date.now();
    // Always fetch elevations to allow actual comparison in metrics calculation
    const elevations = await fetchElevations(allPoints, apiKey);
    const elevTime = Date.now() - elevStart;

    const solveStart = Date.now();
    const solution = solveRouteFromMatrix(matrix, elevations, allPoints, mode);
    const {
        pathIdx,
        totalDist,
        totalDur,
        totalElevGain,
        totalEnergy,
    } = solution;

    // The green comparison reuses the same fetched matrix and elevation data.
    // It is a local computation only and cannot generate a second API request.
    const standardSolution = mode === 'green'
        ? solveRouteFromMatrix(matrix, elevations, allPoints, 'standard')
        : solution;
    const standardEnergy = standardSolution.totalEnergy;
    const standardDistance = standardSolution.totalDist;
    const standardDuration = standardSolution.totalDur;
    const standardElevationGain = standardSolution.totalElevGain;

    const solveTime = Date.now() - solveStart;
    const totalTime = Date.now() - benchmarkStart;

    // ======= FYP BENCHMARK: Log Results =======
    console.log('\n========================================');
    console.log('[ALGO-BENCHMARK] ROUTE OPTIMIZATION RESULTS');
    console.log('========================================');
    console.log(`Mode:              ${mode.toUpperCase()}`);
    console.log(`Points:            ${destinations.length} destinations`);
    console.log('--- Timing ---');
    console.log(`Matrix API Time:   ${matrixTime} ms`);
    console.log(`Elevation API:     ${elevTime} ms`);
    console.log(`TSP Solve Time:    ${solveTime} ms`);
    console.log(`TOTAL Time:        ${totalTime} ms`);
    console.log('--- Metrics ---');
    console.log(`Total Distance:    ${totalDist} m (${(totalDist / 1000).toFixed(2)} km)`);
    console.log(`Total Duration:    ${totalDur} s (${(totalDur / 60).toFixed(1)} min)`);
    console.log(`Elevation Gain:    ${totalElevGain.toFixed(1)} m`);
    console.log(`Energy Score:      ${(totalEnergy || totalDist).toFixed(0)} units`);
    console.log('--- Route Order ---');
    console.log(`Path:              ${pathIdx.map(i => allPoints[i].id).join(' -> ')}`);
    console.log('========================================\n');

    return {
        path: pathIdx.map(i => allPoints[i]),
        metrics: {
            distance: totalDist,
            duration: totalDur,
            elevationGain: totalElevGain,
            energyScore: totalEnergy,
            standardEnergy: standardEnergy,
            standardDistance,
            standardDuration,
            standardElevationGain,
            mode
        }
    };
}
