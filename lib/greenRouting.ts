import type { Coordinate } from '../types/collector';
import { calculateEnergyCost, type RouteMetrics } from './algorithms';

type RouteSource = 'standard' | 'avoidHighways';

interface DirectionsRoute {
  overview_polyline?: { points?: string };
  legs?: Array<{
    distance?: { value?: number };
    duration?: { value?: number };
  }>;
}

interface CandidateRoute {
  source: RouteSource;
  route: DirectionsRoute;
  coordinates: Coordinate[];
  distance: number;
  duration: number;
  elevationGain: number;
  energyScore: number;
}

export interface GreenRouteResult {
  coordinates: Coordinate[];
  metrics: RouteMetrics;
}

function decodePolyline(encoded: string): Coordinate[] {
  let index = 0;
  let lat = 0;
  let lng = 0;
  const coordinates: Coordinate[] = [];

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lat += (result & 1) ? ~(result >> 1) : result >> 1;
    shift = 0;
    result = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lng += (result & 1) ? ~(result >> 1) : result >> 1;
    coordinates.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }

  return coordinates;
}

function summarizeRoute(route: DirectionsRoute) {
  const legs = route.legs || [];
  return legs.reduce(
    (total, leg) => ({
      distance: total.distance + (leg.distance?.value || 0),
      duration: total.duration + (leg.duration?.value || 0),
    }),
    { distance: 0, duration: 0 }
  );
}

export function sampleCoordinates(coordinates: Coordinate[], maxSamples = 24) {
  if (coordinates.length <= maxSamples) return coordinates;

  const sampled: Coordinate[] = [];
  const lastIndex = coordinates.length - 1;
  for (let i = 0; i < maxSamples; i += 1) {
    const index = Math.round((i / (maxSamples - 1)) * lastIndex);
    sampled.push(coordinates[index]);
  }
  return sampled;
}

export async function fetchElevationGain(coordinates: Coordinate[], apiKey: string) {
  const samples = sampleCoordinates(coordinates);
  if (samples.length < 2) return 0;

  const locations = samples.map((point) => `${point.latitude},${point.longitude}`).join('|');
  const url = `https://maps.googleapis.com/maps/api/elevation/json?locations=${locations}&key=${apiKey}`;
  const response = await fetch(url);
  const data = await response.json();

  if (data?.status !== 'OK' || !Array.isArray(data.results)) {
    return 0;
  }

  let gain = 0;
  for (let i = 1; i < data.results.length; i += 1) {
    const prev = data.results[i - 1]?.elevation;
    const next = data.results[i]?.elevation;
    if (typeof prev === 'number' && typeof next === 'number') {
      gain += Math.max(0, next - prev);
    }
  }
  return gain;
}

function candidateEnergy(distance: number, duration: number, elevationGain: number, source: RouteSource) {
  const rollingResistance = distance * 1.0;
  const elevationPenalty = elevationGain * 25.0;
  const idlePenalty = duration * 0.5;
  const localRoadFactor = source === 'avoidHighways' ? 0.82 : 1;
  // Only discount rolling resistance and idle penalty (lower speed = less aerodynamic drag + less congestion).
  // Elevation penalty is gravity-based and unaffected by road type.
  return (rollingResistance + idlePenalty) * localRoadFactor + elevationPenalty;
}

async function fetchDirectionsCandidates(
  origin: Coordinate,
  destination: Coordinate,
  apiKey: string,
  source: RouteSource
) {
  const avoid = source === 'avoidHighways' ? '&avoid=highways' : '';
  const url = [
    'https://maps.googleapis.com/maps/api/directions/json',
    `?origin=${origin.latitude},${origin.longitude}`,
    `&destination=${destination.latitude},${destination.longitude}`,
    '&mode=driving',
    '&alternatives=true',
    avoid,
    `&key=${apiKey}`,
  ].join('');

  const response = await fetch(url);
  const json = await response.json();

  if (json?.status !== 'OK' || !Array.isArray(json.routes)) {
    return [];
  }

  return json.routes.map((route: DirectionsRoute) => ({ source, route }));
}

async function scoreCandidate(
  source: RouteSource,
  route: DirectionsRoute,
  apiKey: string
): Promise<CandidateRoute | null> {
  const encoded = route.overview_polyline?.points;
  if (!encoded) return null;

  const coordinates = decodePolyline(encoded);
  const { distance, duration } = summarizeRoute(route);
  if (!coordinates.length || !distance || !duration) return null;

  const elevationGain = await fetchElevationGain(coordinates, apiKey);
  const energyScore = candidateEnergy(distance, duration, elevationGain, source);

  return {
    source,
    route,
    coordinates,
    distance,
    duration,
    elevationGain,
    energyScore,
  };
}

async function fetchBestGreenLeg(origin: Coordinate, destination: Coordinate, apiKey: string) {
  const rawCandidates = [
    ...(await fetchDirectionsCandidates(origin, destination, apiKey, 'standard')),
    ...(await fetchDirectionsCandidates(origin, destination, apiKey, 'avoidHighways')),
  ];

  const seenPolylines = new Set<string>();
  const uniqueCandidates = rawCandidates.filter(({ route }) => {
    const encoded = route.overview_polyline?.points;
    if (!encoded || seenPolylines.has(encoded)) return false;
    seenPolylines.add(encoded);
    return true;
  });

  const scored = (await Promise.all(
    uniqueCandidates.map(({ source, route }) => scoreCandidate(source, route, apiKey))
  )).filter(Boolean) as CandidateRoute[];

  if (scored.length === 0) {
    throw new Error('No green route candidates returned by Directions API.');
  }

  const standard = scored.find((candidate) => candidate.source === 'standard') || scored[0];
  const best = scored.reduce((currentBest, candidate) =>
    candidate.energyScore < currentBest.energyScore ? candidate : currentBest
    , standard);

  return { selected: best, standard };
}

export async function fetchGreenRoute(
  origin: Coordinate,
  stops: Coordinate[],
  apiKey: string
): Promise<GreenRouteResult> {
  if (stops.length === 0) {
    throw new Error('Green route requires at least one stop.');
  }

  let current = origin;
  let coordinates: Coordinate[] = [];
  let distance = 0;
  let duration = 0;
  let elevationGain = 0;
  let energyScore = 0;
  let standardEnergy = 0;
  let standardDistance = 0;
  let standardDuration = 0;
  let standardElevationGain = 0;

  for (const stop of stops) {
    const { selected, standard } = await fetchBestGreenLeg(current, stop, apiKey);
    const legCoordinates = coordinates.length > 0
      ? selected.coordinates.slice(1)
      : selected.coordinates;

    coordinates = [...coordinates, ...legCoordinates];
    distance += selected.distance;
    duration += selected.duration;
    elevationGain += selected.elevationGain;
    energyScore += selected.energyScore;
    standardEnergy += standard.energyScore;
    standardDistance += standard.distance;
    standardDuration += standard.duration;
    standardElevationGain += standard.elevationGain;
    current = stop;
  }

  return {
    coordinates,
    metrics: {
      distance,
      duration,
      elevationGain,
      energyScore,
      standardEnergy: Math.max(standardEnergy, energyScore),
      standardDistance,
      standardDuration,
      standardElevationGain,
      mode: 'green',
    },
  };
}
