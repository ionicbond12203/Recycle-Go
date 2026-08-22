export type BillableGoogleApi = 'matrix' | 'directions' | 'elevation' | 'vision';
export type BillableGoogleService = BillableGoogleApi | 'gemini';

export interface GoogleApiUsageSummary {
  readonly enabled: boolean;
  readonly matrixElements: number;
  readonly directionsRequests: number;
  readonly elevationRequests: number;
  readonly visionRequests: number;
  readonly limits: Readonly<Record<BillableGoogleApi, number>>;
}

export interface GoogleApiCostGuardConfig {
  enabled: boolean;
  limits: Record<BillableGoogleApi, number>;
}

const DEFAULT_LIMITS: Record<BillableGoogleApi, number> = {
  matrix: 500,
  directions: 100,
  elevation: 100,
  vision: 10,
};

function positiveInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function environmentConfig(): GoogleApiCostGuardConfig {
  return {
    // This must be an explicit opt-in. Missing, misspelled, and all other values
    // intentionally fail closed.
    enabled: process.env.EXPO_PUBLIC_ENABLE_BILLABLE_GOOGLE_APIS === 'true',
    limits: {
      matrix: positiveInteger(process.env.EXPO_PUBLIC_GOOGLE_MATRIX_ELEMENTS_SESSION_LIMIT, DEFAULT_LIMITS.matrix),
      directions: positiveInteger(process.env.EXPO_PUBLIC_GOOGLE_DIRECTIONS_REQUESTS_SESSION_LIMIT, DEFAULT_LIMITS.directions),
      elevation: positiveInteger(process.env.EXPO_PUBLIC_GOOGLE_ELEVATION_REQUESTS_SESSION_LIMIT, DEFAULT_LIMITS.elevation),
      vision: positiveInteger(process.env.EXPO_PUBLIC_GOOGLE_VISION_REQUESTS_SESSION_LIMIT, DEFAULT_LIMITS.vision),
    },
  };
}

export class BillableApiLimitError extends Error {
  readonly api: BillableGoogleService;
  readonly attempted: number;
  readonly used: number;
  readonly limit: number;
  readonly reason: 'disabled' | 'limit';

  constructor(
    api: BillableGoogleService,
    attempted: number,
    used: number,
    limit: number,
    reason: 'disabled' | 'limit'
  ) {
    const message = reason === 'disabled'
      ? `Billable Google ${api} API is disabled. Set EXPO_PUBLIC_ENABLE_BILLABLE_GOOGLE_APIS=true to opt in.`
      : `Billable Google ${api} API session limit reached (${used}/${limit}); blocked ${attempted} additional unit(s).`;
    super(message);
    this.name = 'BillableApiLimitError';
    this.api = api;
    this.attempted = attempted;
    this.used = used;
    this.limit = limit;
    this.reason = reason;
  }
}

export function createGoogleApiCostGuard(config: GoogleApiCostGuardConfig) {
  const usage: Record<BillableGoogleApi, number> = {
    matrix: 0,
    directions: 0,
    elevation: 0,
    vision: 0,
  };
  const notifiedApis = new Set<BillableGoogleService>();

  return {
    assertEnabled(service: BillableGoogleService): void {
      if (!config.enabled) {
        const limit = service === 'gemini' ? 0 : config.limits[service];
        const used = service === 'gemini' ? 0 : usage[service];
        throw new BillableApiLimitError(service, 1, used, limit, 'disabled');
      }
    },

    reserve(api: BillableGoogleApi, amount = 1): void {
      if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new Error(`Invalid ${api} usage amount: ${amount}`);
      }
      const used = usage[api];
      const limit = config.limits[api];
      if (!config.enabled) {
        throw new BillableApiLimitError(api, amount, used, limit, 'disabled');
      }
      if (used + amount > limit) {
        throw new BillableApiLimitError(api, amount, used, limit, 'limit');
      }
      usage[api] += amount;
    },

    getUsageSummary(): GoogleApiUsageSummary {
      return Object.freeze({
        enabled: config.enabled,
        matrixElements: usage.matrix,
        directionsRequests: usage.directions,
        elevationRequests: usage.elevation,
        visionRequests: usage.vision,
        limits: Object.freeze({ ...config.limits }),
      });
    },

    shouldNotify(error: unknown): boolean {
      if (!(error instanceof BillableApiLimitError) || notifiedApis.has(error.api)) return false;
      notifiedApis.add(error.api);
      return true;
    },
  };
}

const sessionGuard = createGoogleApiCostGuard(environmentConfig());

export const getGoogleApiUsageSummary = () => sessionGuard.getUsageSummary();
export const shouldNotifyBillableApiError = (error: unknown) => sessionGuard.shouldNotify(error);
export const assertBillableGoogleApisEnabled = (service: BillableGoogleService = 'gemini') => sessionGuard.assertEnabled(service);

export function calculateMatrixElements(originCount: number, destinationCount: number): number {
  if (!Number.isSafeInteger(originCount) || originCount < 0 || !Number.isSafeInteger(destinationCount) || destinationCount < 0) {
    throw new Error('Matrix origin and destination counts must be non-negative integers.');
  }
  return originCount * destinationCount;
}

export function shouldUseDistanceMatrix(destinationCount: number): boolean {
  return destinationCount > 1;
}

export function getRouteStopLimit(): number {
  const configured = positiveInteger(process.env.EXPO_PUBLIC_GOOGLE_ROUTE_STOP_LIMIT, -1);
  if (configured >= 0) return configured;
  return process.env.NODE_ENV === 'production' ? Number.MAX_SAFE_INTEGER : 5;
}

interface CoordinateLike {
  latitude: number;
  longitude: number;
}

export interface DirectionsRequest {
  origin: CoordinateLike;
  destination: CoordinateLike;
  waypoints?: CoordinateLike[];
  mode?: string;
  avoidHighways?: boolean;
  alternatives?: boolean;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const DIRECTIONS_TTL_MS = 5 * 60_000;
const ELEVATION_TTL_MS = 10 * 60_000;
const MATRIX_TTL_MS = 60_000;
const directionsCache = new Map<string, CacheEntry<any>>();
const elevationCache = new Map<string, CacheEntry<any>>();
const matrixCache = new Map<string, CacheEntry<any>>();
const directionsInFlight = new Map<string, Promise<any>>();
const elevationInFlight = new Map<string, Promise<any>>();
const matrixInFlight = new Map<string, Promise<any>>();

let billableFetch: typeof fetch = (...args) => fetch(...args);

function coordinateKey(point: CoordinateLike): string {
  return `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`;
}

function pruneExpired<T>(cache: Map<string, CacheEntry<T>>, now: number): void {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key);
  }
}

async function cachedRequest<T>(
  key: string,
  cache: Map<string, CacheEntry<T>>,
  inFlight: Map<string, Promise<T>>,
  ttlMs: number,
  request: () => Promise<T>,
  canCache: (value: T) => boolean
): Promise<T> {
  const now = Date.now();
  pruneExpired(cache, now);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;
  const pending = inFlight.get(key);
  if (pending) return pending;

  const promise = request()
    .then((value) => {
      if (canCache(value)) cache.set(key, { expiresAt: Date.now() + ttlMs, value });
      return value;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}

export async function fetchGoogleDirections(request: DirectionsRequest, apiKey: string): Promise<any> {
  const normalized = {
    origin: coordinateKey(request.origin),
    destination: coordinateKey(request.destination),
    waypoints: (request.waypoints || []).map(coordinateKey),
    mode: (request.mode || 'driving').toLowerCase(),
    avoidHighways: request.avoidHighways === true,
    alternatives: request.alternatives === true,
  };
  const key = JSON.stringify(normalized);

  return cachedRequest(key, directionsCache, directionsInFlight, DIRECTIONS_TTL_MS, async () => {
    sessionGuard.reserve('directions');
    const query = [
      `origin=${encodeURIComponent(normalized.origin)}`,
      `destination=${encodeURIComponent(normalized.destination)}`,
      `mode=${encodeURIComponent(normalized.mode)}`,
      `alternatives=${normalized.alternatives}`,
      normalized.avoidHighways ? 'avoid=highways' : '',
      normalized.waypoints.length > 0 ? `waypoints=${encodeURIComponent(normalized.waypoints.join('|'))}` : '',
      `key=${encodeURIComponent(apiKey)}`,
    ].filter(Boolean).join('&');
    const response = await billableFetch(`https://maps.googleapis.com/maps/api/directions/json?${query}`);
    return response.json();
  }, (value) => value?.status === 'OK');
}

export async function fetchGoogleElevation(coordinates: CoordinateLike[], apiKey: string): Promise<any> {
  const locations = coordinates.map(coordinateKey);
  const key = `coordinates:${locations.join('|')}`;
  return cachedRequest(key, elevationCache, elevationInFlight, ELEVATION_TTL_MS, async () => {
    sessionGuard.reserve('elevation');
    const response = await billableFetch(
      `https://maps.googleapis.com/maps/api/elevation/json?locations=${encodeURIComponent(locations.join('|'))}&key=${encodeURIComponent(apiKey)}`
    );
    return response.json();
  }, (value) => value?.status === 'OK');
}

export async function fetchGoogleDistanceMatrix(points: CoordinateLike[], apiKey: string): Promise<any> {
  const normalizedPoints = points.map(coordinateKey);
  const key = normalizedPoints.join('|');
  return cachedRequest(key, matrixCache, matrixInFlight, MATRIX_TTL_MS, async () => {
    const n = normalizedPoints.length;
    sessionGuard.reserve('matrix', calculateMatrixElements(n, n));
    const destinations = normalizedPoints.join('|');
    const chunkSize = Math.max(1, Math.floor(100 / n));
    const allRows: any[] = [];

    for (let i = 0; i < n; i += chunkSize) {
      const origins = normalizedPoints.slice(i, i + chunkSize).join('|');
      const query = `origins=${encodeURIComponent(origins)}&destinations=${encodeURIComponent(destinations)}&key=${encodeURIComponent(apiKey)}`;
      const response = await billableFetch(`https://maps.googleapis.com/maps/api/distancematrix/json?${query}`);
      const data = await response.json();
      if (data?.status !== 'OK') return data;
      allRows.push(...(data.rows || []));
    }

    return {
      status: 'OK',
      rows: allRows,
      origin_addresses: allRows.map(() => ''),
      destination_addresses: normalizedPoints.map(() => ''),
    };
  }, (value) => value?.status === 'OK');
}

export async function fetchGoogleVision(body: unknown, apiKey: string): Promise<any> {
  sessionGuard.reserve('vision');
  const response = await billableFetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.json();
}

export async function fetchGoogleGenerativeVision(url: string, init: RequestInit): Promise<Response> {
  sessionGuard.reserve('vision');
  return billableFetch(url, init);
}

export async function fetchGoogleGemini(url: string, init: RequestInit): Promise<Response> {
  sessionGuard.assertEnabled('gemini');
  return billableFetch(url, init);
}

// Offline-test hooks. They are deliberately explicit so production code cannot
// accidentally bypass the guard by supplying its own fetch implementation.
export function setBillableGoogleFetchForTests(fetchImplementation: typeof fetch): void {
  billableFetch = fetchImplementation;
}

export function resetGoogleApiCachesForTests(): void {
  directionsCache.clear();
  elevationCache.clear();
  matrixCache.clear();
  directionsInFlight.clear();
  elevationInFlight.clear();
  matrixInFlight.clear();
}
