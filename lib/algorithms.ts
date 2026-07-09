// lib/algorithms.ts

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
export function getHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371e3;
    const f1 = (lat1 * Math.PI) / 180;
    const f2 = (lat2 * Math.PI) / 180;
    const df = ((lat2 - lat1) * Math.PI) / 180;
    const dl = ((lon2 - lon1) * Math.PI) / 180;

    const a = Math.sin(df / 2) * Math.sin(df / 2) +
        Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

/**
 * Fetches real road distance and duration matrix from Google.
 * Automatically batches requests to stay under 100-element API limit.
 */
export async function fetchRoadMatrix(points: Point[], apiKey: string): Promise<any> {
    const n = points.length;
    const totalElements = n * n;
    const destinations = points.map(p => `${p.latitude},${p.longitude}`).join('|');

    // If under 100 elements, single request (original behavior)
    if (totalElements <= 100) {
        const origins = points.map(p => `${p.latitude},${p.longitude}`).join('|');
        const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${origins}&destinations=${origins}&key=${apiKey}`;
        const response = await fetch(url);
        return response.json();
    }

    // Batch: split origins into chunks where chunkSize * n <= 100
    const chunkSize = Math.max(1, Math.floor(100 / n));
    console.log(`[ALGO-DEBUG] Batching matrix: ${n} points, ${totalElements} elements, chunk size: ${chunkSize}`);

    const allRows: any[] = [];

    for (let i = 0; i < n; i += chunkSize) {
        const originSlice = points.slice(i, i + chunkSize);
        const origins = originSlice.map(p => `${p.latitude},${p.longitude}`).join('|');
        const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${origins}&destinations=${destinations}&key=${apiKey}`;

        const response = await fetch(url);
        const data = await response.json();

        if (data.status !== 'OK') {
            // Return the error for the validation layer to handle
            return data;
        }

        allRows.push(...data.rows);
    }

    // Reconstruct the full matrix response
    return {
        status: 'OK',
        rows: allRows,
        origin_addresses: allRows.map(() => ''),
        destination_addresses: points.map(() => ''),
    };
}

/**
 * Fetches elevation data for coordinate points from Google.
 */
export async function fetchElevations(points: Point[], apiKey: string): Promise<Record<string, number>> {
    const locations = points.map(p => `${p.latitude},${p.longitude}`).join('|');
    const url = `https://maps.googleapis.com/maps/api/elevation/json?locations=${locations}&key=${apiKey}`;
    const response = await fetch(url);
    const data = await response.json();

    const elevationMap: Record<string, number> = {};
    points.forEach((p, i) => {
        elevationMap[p.id] = data.results[i].elevation;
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
        const next = path[i+1];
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

    const n = allPoints.length;
    let pathIdx: number[] = [];
    let totalDist = 0;
    let totalDur = 0;
    let totalElevGain = 0;
    let totalEnergy = 0;

    // Use exact brute force search for smaller queues (<= 9 points) to guarantee global optimality.
    // Use greedy Nearest Neighbor fallback for larger queues to avoid UI thread lag.
    if (n <= 9) {
        console.log(`[ALGO-DEBUG] Solving TSP exactly using Brute Force for ${n} points...`);
        const exactResult = solveExactTSP(matrix, elevations, allPoints, mode);
        pathIdx = exactResult.pathIdx;
        totalDist = exactResult.totalDist;
        totalDur = exactResult.totalDur;
        totalElevGain = exactResult.totalElevGain;
        totalEnergy = exactResult.totalEnergy;
    } else {
        console.log(`[ALGO-DEBUG] Solving TSP using Nearest Neighbor fallback for ${n} points...`);
        const unvisited = [...Array(n).keys()].slice(1);
        let currentIdx = 0;
        pathIdx.push(0);

        while (unvisited.length > 0) {
            let bestNext = -1;
            let bestCost = Infinity;

            for (const next of unvisited) {
                const element = matrix.rows[currentIdx]?.elements?.[next];
                if (!element || element.status !== 'OK' || !element.distance || !element.duration) {
                    continue;
                }

                const d = element.distance.value;
                const t = element.duration.value;

                // Fix: Safely default elevation to 20 if API returned undefined to prevent NaN costs
                const e1 = elevations[allPoints[currentIdx].id] ?? 20;
                const e2 = elevations[allPoints[next].id] ?? 20;
                let cost = d;
                if (mode === 'green') {
                    cost = calculateEnergyCost(d, t, e1, e2);
                }

                if (cost < bestCost) {
                    bestCost = cost;
                    bestNext = next;
                }
            }

            if (bestNext === -1) {
                console.warn(`[ALGO-DEBUG] No reachable point from index ${currentIdx}, stopping NN search`);
                break;
            }

            const chosenElement = matrix.rows[currentIdx].elements[bestNext];
            totalDist += chosenElement.distance.value;
            totalDur += chosenElement.duration.value;

            const e1 = elevations[allPoints[currentIdx].id] ?? 20;
            const e2 = elevations[allPoints[bestNext].id] ?? 20;
            totalElevGain += Math.max(0, e2 - e1);

            const stepEnergy = calculateEnergyCost(
                chosenElement.distance.value,
                chosenElement.duration.value,
                e1,
                e2
            );
            totalEnergy += stepEnergy;

            pathIdx.push(bestNext);
            unvisited.splice(unvisited.indexOf(bestNext), 1);
            currentIdx = bestNext;
        }

        // Apply 2-Opt local optimization to solve the Nearest Neighbor "greedy trap"
        console.log(`[ALGO-DEBUG] Applying 2-Opt optimization to initial NN path of length ${pathIdx.length}...`);
        pathIdx = optimize2Opt(pathIdx, matrix, elevations, allPoints, mode);

        // Recalculate metrics based on the optimized path
        const optimizedMetrics = calculatePathMetrics(pathIdx, matrix, elevations, allPoints);
        totalDist = optimizedMetrics.dist;
        totalDur = optimizedMetrics.dur;
        totalElevGain = optimizedMetrics.elevGain;
        totalEnergy = optimizedMetrics.energy;
    }

    const solveTime = Date.now() - solveStart;
    const totalTime = Date.now() - benchmarkStart;

    // Run standard mode solve in the background to calculate its energy cost as the baseline for comparison
    let standardEnergy = totalEnergy;
    let standardDistance = totalDist;
    let standardDuration = totalDur;
    let standardElevationGain = totalElevGain;

    if (mode === 'green' && destinations.length > 0) {
        try {
            const standardResult = await solveRealTSP(start, destinations, apiKey, 'standard');
            standardEnergy = standardResult.metrics.energyScore;
            standardDistance = standardResult.metrics.distance;
            standardDuration = standardResult.metrics.duration;
            standardElevationGain = standardResult.metrics.elevationGain;
        } catch (e) {
            console.error("Failed to run standard TSP for comparison:", e);
        }
    }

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
