import { useCollectorText } from '../../hooks/collector/useCollectorText';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MapView from 'react-native-maps';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import CollectorMapLayer from '../../components/collector/CollectorMapLayer';
import { InternalDrivingOverlay, NavigationOverviewPanel } from '../../components/collector/CollectorNavigationPanels';
import CollectorRequestPopup from '../../components/collector/CollectorRequestPopup';
import RouteOverview from '../../components/collector/RouteOverview';
import ArrivalPanel from '../../components/collector/ArrivalPanel';
import { CompletedScreen, SearchingPanel, TripInProgressPanel } from '../../components/collector/CollectorStatusPanels';
import { collectorHomeStyles as styles } from '../../components/collector/collectorHomeStyles';
import ContributorListModal from '../../components/collector/ContributorListModal';
import InnovationVisualizerModal from '../../components/collector/InnovationVisualizerModal';
import WeightVerificationModal from '../../components/collector/WeightVerificationModal';
import ChatModal from '../../components/contributor/ChatModal';
import EcoBot from '../../components/EcoBot';
import JobDetailModal from '../../components/JobDetailModal';
import {
  CAMERA_UPDATE_INTERVAL_MS,
  DRIVER_MARKER_UPDATE_INTERVAL_MS,
  DRIVING_VIEW_CONFIG,
  SUPABASE_SYNC_INTERVAL_MS,
  TURN_DISTANCE_DELTA_M,
  TURN_DISTANCE_UPDATE_INTERVAL_MS,
} from '../../constants/CollectorNavigation';
import { GameMechanics } from '../../constants/GameMechanics';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import { getIconForManeuver, stripHtml } from '../../hooks/collector/collectorNavigationHelpers';
import { useCollectorBackHandler } from '../../hooks/collector/useCollectorBackHandler';
import { useCollectorChat } from '../../hooks/collector/useCollectorChat';
import { useCollectorIdentity } from '../../hooks/collector/useCollectorIdentity';
import { useCollectorJobs } from '../../hooks/collector/useCollectorJobs';
import { useCollectorLocation } from '../../hooks/collector/useCollectorLocation';
import { useCollectorNavigation } from '../../hooks/collector/useCollectorNavigation';
import { useCollectorSafetyAdvisor } from '../../hooks/collector/useCollectorSafetyAdvisor';
import { useCollectorStats } from '../../hooks/collector/useCollectorStats';
import { useCollectorTransactions } from '../../hooks/collector/useCollectorTransactions';
import { getHaversineDistance, Point, RouteMetrics, solveRealTSP } from '../../lib/algorithms';
import { useCollectorTracking } from '../../hooks/collector/useCollectorTracking';
import {
  getRouteStopLimit,
  shouldNotifyBillableApiError,
  shouldUseDistanceMatrix,
} from '../../lib/googleApiCostGuard';
import { drivingProgress, stepBearing, validStep } from '../../domain/collector/driving';
import { usePickupArrival } from '../../hooks/collector/usePickupArrival';
import { shouldRefreshRoute } from '../../lib/routeRefreshPolicy';
import { type PickupIssue, type StoredLeg, orderedStops, remainingTrip, pickupAddress, isRoutingTestStop, resumeDriving, routeSelection, stopProgress } from '../../domain/collector/pickupRoute';
import { withPickupTimeout } from '../../services/collector/pickupTimeout';
import { verifyQueue, claimPickup, findNearbyCollectorJobs } from '../../services/collector/collectorJobsService';
import { CollectorAppState, Job, MapType, Transaction } from '../../types';
import type { AlgorithmMode, DirectionsLeg, Coordinate, NavigationMode, NextTurn, RouteStep } from '../../types/collector';


// --- Configuration ---
/** Google Maps API Key from environment variables. Essential for MapView and Directions API. */
const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY!;
type TurnState = Omit<NextTurn, 'subInstruction'> & { hint: 'finding' | 'toPickup' | 'toTurn'; upcoming?: RouteStep };
const awaitingDirections: TurnState = {
  instruction: '',
  hint: 'finding',
  distance: '',
  icon: 'navigation',
};

async function getFreshSearchLocation() {
  const location = await withPickupTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
  if (Date.now() - location.timestamp > 15_000) throw new Error('Waiting for a fresh location');
  return location;
}

/**
 * CollectorHomeScreen Component
 * 
 * This is the main operational dashboard for Collectors (Drivers).
 * It handles:
 * 1. Map visualization and navigation (Google Maps).
 * 2. Real-time job searching and routing (Multi-stop optimization).
 * 3. Collecting waste and verifying weights.
 * 4. Chatting with contributors.
 * 
 * Architecture:
 * - Uses a state machine (`appState`) to manage UI modes (idle, searching, navigating, driving, etc.).
 * - Integrates with Supabase Realtime for chat and transaction updates.
 * - Uses Expo Location for high-accuracy tracking during active trips.
 */

export default function CollectorHomeScreen() {
  const { user } = useAuth();
  const { collectorId } = useCollectorIdentity(user);
  if (!collectorId) return null;
  return <CollectorSession key={collectorId} collectorId={collectorId} />;
}

function CollectorSession({ collectorId }: { collectorId: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [map, setMap] = useState<MapView | null>(null);
  const { height } = useWindowDimensions();
  const { colors, isDark } = useTheme();
  const copy = useCollectorText();
  const { t } = useLanguage();

  // --- Main Application State ---
  /**
   * Primary state machine for the collector's workflow.
   * - `idle`: Default state, waiting to search.
   * - `searching`: Finding nearby jobs.
   * - `request_received`: Jobs found, potential queue building.
   * - `navigating`: Route accepted, showing overview.
   * - `driving`: Turn-by-turn navigation active.
   * - `arrived`: At pickup location.
   * - `completed`: Job finished, showing summary.
   */
  const [appState, setAppState] = useState<CollectorAppState>('idle');

  /** Initial viewport and search zoom. The live driver fix is tracked separately. */
  const [region, setRegion] = useState({
    latitude: 3.1390,
    longitude: 101.6869,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });
  const [driverLocation, setDriverLocation] = useState<Coordinate>({ latitude: 3.1390, longitude: 101.6869 });
  const [routeOrigin, setRouteOrigin] = useState<Coordinate>({ latitude: 3.1390, longitude: 101.6869 });
  const [permission, setPermission] = useState(false);

  // --- Job & Queue State ---
  /** List of fetched potential jobs nearby. */
  const [availableJobs, setAvailableJobs] = useState<Job[]>([]);
  /** The currently focused job (for navigation or details). */
  const [activeJob, setActiveJob] = useState<Job | null>(null);
  /** 
   * Queue of jobs for multi-stop routing. 
   * Users can add multiple jobs to this queue before starting the route.
   */
  const [activeQueue, setActiveQueue] = useState<Job[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [legs, setLegs] = useState<StoredLeg[]>([]);
  const [metricsScope, setMetricsScope] = useState<'leg' | 'plan' | 'tail'>('leg');
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState(false);
  const [following, setFollowing] = useState(true);
  const northUpRef = useRef(false);
  const [northUp, setNorthUp] = useState(false);
  const [routeFailed, setRouteFailed] = useState(false);
  const [routeRetry, setRouteRetry] = useState(0);
  const [completedStops, setCompletedStops] = useState(0);
  const [arrivalHeight, setArrivalHeight] = useState(0);
  const [issue, setIssue] = useState<PickupIssue>();
  const [routeTotal, setRouteTotal] = useState(0);
  const [assignmentUncertain, setAssignmentUncertain] = useState(false);
  const progress = stopProgress(completedStops, activeQueue.length, routeTotal);
  const [showFullQueueRoute, setShowFullQueueRoute] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [nearbyChoices, setNearbyChoices] = useState<string[]>([]);
  const listedJobs = nearbyChoices.length ? availableJobs.filter(job => nearbyChoices.includes(job.id)) : availableJobs;
  const [showContributorListModal, setShowContributorListModal] = useState(false);

  /** Calculated route metrics (distance/duration) from Directions API. */
  const [routeInfo, setRouteInfo] = useState<{ distance: number, duration: number } | null>(null);
  const [mapType, setMapType] = useState<MapType>('standard');

  // --- Navigation & Routing Preferences ---
  /**
   * `internal`: Use in-app turn-by-turn overlay.
   * `external`: Launch Google Maps/Waze app.
   */
  const [navigationMode, setNavigationMode] = useState<NavigationMode>('internal');
  const guiding = appState === 'driving' && navigationMode === 'internal';
  // --- Real-time Navigation Logic ---
  /** Full list of maneuvers/steps for the current route leg. */
  const routeStepsRef = useRef<RouteStep[]>([]);
  /** Index of the current step in `routeStepsRef`. */
  const currentStepIndexRef = useRef(0);
  const latestDriverLocationRef = useRef<Coordinate>({ latitude: 3.1390, longitude: 101.6869 });
  const routeOriginRef = useRef<Coordinate>({ latitude: 3.1390, longitude: 101.6869 });
  const lastCameraUpdateRef = useRef(0);
  const lastDriverMarkerUpdateRef = useRef(0);
  const lastSupabaseSyncRef = useRef(0);
  const lastRouteRefreshRef = useRef(0);
  const routeCalculationInFlightRef = useRef(false);
  const smoothedHeadingRef = useRef(0);
  const lastTurnDistanceRef = useRef<number | null>(null);
  const lastTurnDistanceUpdateRef = useRef(0);
  const [located, setLocated] = useState(false);
  const [locationAttempt, setLocationAttempt] = useState(0);
  const lastFix = useRef(0);
  const arrivalLock = useRef(false);
  const arrival = usePickupArrival(appState === 'driving' ? activeJob : null);

  // --- Driving UI State ---
  /** Stores the next navigation instruction to display to the driver. */
  const [nextTurn, setNextTurn] = useState<TurnState>(awaitingDirections);

  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const handleRouteMetricsReady = React.useCallback((newMetrics: RouteMetrics) => {
    // Drawn-route metrics only fill in when no solver result exists (single-job accept).
    // After route optimisation, keep the solver's metrics for both modes so distance,
    // duration, elevation gain and energy saved are all measured the same way
    // (matching the [ALGO-BENCHMARK] logs). The drawn routes sample elevation at
    // different resolutions per mode, so their values are not comparable.
    setRouteMetrics(prev => metricsScope === 'leg' ? newMetrics : prev ?? newMetrics);
  }, [metricsScope]);
  const [showInnovationModal, setShowInnovationModal] = useState(false);
  const handleBillableRouteError = React.useCallback((error: unknown) => {
    console.warn('Route request failed', error);
    if (shouldNotifyBillableApiError(error)) {
      Alert.alert(
        copy('budget'),
        copy('blocked')
      );
    }
  }, [copy]);
  const onRouteError = React.useCallback((error: unknown) => {
    setRouteFailed(true);
    handleBillableRouteError(error);
  }, [handleBillableRouteError]);
  const {
    algorithmMode,
    algoToggleWidth,
    algoThumbX,
    algorithmModeRef,
    algoToggleWidthRef,
    algorithmModeSwipeResponder,
    selectAlgorithmMode,
    setAlgoToggleWidth,
    setAlgoThumbX,
  } = useCollectorNavigation();
  const onTrip = appState === 'navigating' || appState === 'driving' || appState === 'arrived';
  const { isChatOpen, setIsChatOpen, messages, handleSendMessage } = useCollectorChat(collectorId, onTrip ? activeJob?.id : undefined);
  const { balance, totalWeight } = useCollectorStats();
  const {
    isWeightModalOpen,
    setIsWeightModalOpen,
    actualWeight,
    setActualWeight,
    phase,
    openWeightReview,
    currentTransactionId,
    restorePending,
    submitWeight,
    lastTransaction,
    setLastTransaction,
    hasPendingWeightConfirmation,
    cancelWeightConfirmation,
  } = useCollectorTransactions({
    onConfirmed: (transaction) => handleFinishJob(transaction),
  });

  // --- AI Agent State ---
  const [isEcoBotOpen, setIsEcoBotOpen] = useState(false);
  const [initialEcoBotMsg, setInitialEcoBotMsg] = useState<string | undefined>(undefined);
  const [showSafetyTooltip, setShowSafetyTooltip] = useState(false);
  const [tooltipText, setTooltipText] = useState("");

  useCollectorSafetyAdvisor({
    activeJob,
    appState,
    setInitialEcoBotMsg,
    setTooltipText,
    setShowSafetyTooltip,
  });
  const { updateSupabaseLocation } = useCollectorLocation({ collectorId, appState });
  const { resolveAddressForJob, ready, failed, outsideRadius, retryRestore, saveBeforeHandoff } = useCollectorJobs({
    collectorId,
    setActiveJob,
    setAvailableJobs,
    setActiveQueue,
    snapshot: {
      history, legs, metricsScope,
      ids: activeQueue.map(job => job.id),
      currentId: onTrip ? activeJob?.id ?? null : null,
      transactionId: currentTransactionId,
      issue: onTrip ? issue : undefined,
      arrived: appState === 'arrived',
      drivingMode: appState === 'driving' ? navigationMode : undefined,
      completed: completedStops,
      total: routeTotal,
      mode: algorithmMode,
      metrics: routeMetrics,
      overview: showFullQueueRoute,
    },
    onRestore: ({ queue, job, saved, completed, total, arrived, receipt }) => {
      setAssignmentUncertain(false);
      setHistory(saved?.history ?? []);
      setLegs(saved?.legs ?? []);
      setMetricsScope(saved?.metricsScope ?? (queue.length > 1 ? 'plan' : 'leg'));
      setIssue(job && saved?.currentId === job.id ? saved.issue : undefined);
      setActiveQueue(queue);
      setActiveJob(job);
      setAvailableJobs(job ? [] : queue);
      setCompletedStops(queue.length ? completed : 0);
      setRouteTotal(queue.length && saved?.total ? total : 0);
      if (saved && queue.length) selectAlgorithmMode(saved.mode);
      if (job) {
        // A previous leg may have been drawn from a stale GPS origin.
        // Only solver metrics describe the saved plan across sessions.
        const solverPlan = saved?.metricsScope === 'plan' || saved?.metricsScope === 'tail';
        setRouteMetrics(solverPlan ? saved?.metrics ?? null : null);
        const resume = resumeDriving(saved, job.id, arrived);
        setShowFullQueueRoute(!!saved?.overview && !arrived && !resume);
        if (resume) setFollowing(true);
        setNavigationMode(resume ?? 'internal');
        setAppState(arrived ? 'arrived' : resume ? 'driving' : 'navigating');
        if (receipt?.status === 'pending') restorePending(receipt);
      } else if (queue.length) {
        setAppState('request_received');
        setShowContributorListModal(true);
      } else if (receipt?.status === 'confirmed') {
        setLastTransaction(receipt);
        setAppState('completed');
      } else {
        setAppState('idle');
      }
    },
  });

  const [heading, setHeading] = useState(0);
  const [previewHeight, setPreviewHeight] = useState(0);
  const [overviewHeight, setOverviewHeight] = useState(0);
  const previewBottom = insets.bottom + 10;
  const panelHeight = appState === 'navigating' ? overviewHeight : previewBottom + previewHeight;
  useEffect(() => {
    if (map && located && appState === 'idle') {
      map.animateToRegion({ ...latestDriverLocationRef.current, latitudeDelta: 0.05, longitudeDelta: 0.05 }, 500);
    }
  }, [map, located, appState]);

  const setStableRouteOrigin = React.useCallback((coordinate: Coordinate) => {
    routeOriginRef.current = coordinate;
    lastRouteRefreshRef.current = Date.now();
    setRouteOrigin(prev => prev.latitude === coordinate.latitude && prev.longitude === coordinate.longitude ? prev : coordinate);
  }, []);

  const fitPoints = useRef<Job[]>([]);
  const [previewQueue, setPreviewQueue] = useState(false);
  const fitJobs = (appState === 'navigating' && showFullQueueRoute) || (appState === 'request_received' && previewQueue && activeQueue.length) ? activeQueue
    : activeJob ? [activeJob] : availableJobs;
  const focusId = activeJob?.id;
  React.useLayoutEffect(() => { fitPoints.current = fitJobs; });
  const fitOrder = fitJobs.map(job => job.id).join(',');
  useEffect(() => {
    if (!located || (appState !== 'request_received' && appState !== 'navigating')) return;
    const frame = requestAnimationFrame(() => {
      const points = fitPoints.current;
      if (!points.length) return;
      map?.fitToCoordinates(
        [latestDriverLocationRef.current, ...points.map(({ latitude, longitude }) => ({ latitude, longitude }))],
        { edgePadding: { top: 88, right: 110, bottom: 44, left: 44 }, animated: true }
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [appState, focusId, fitOrder, panelHeight, showFullQueueRoute, located, map]);

  useEffect(() => {
    let live = true;
    void (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!live || status !== 'granted') return;
      setPermission(true);
      const fix = await withPickupTimeout(Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest, mayShowUserSettingsDialog: true,
      }), 12000);
      if (!live || lastFix.current || Date.now() - fix.timestamp > 15000) return;
      lastFix.current = fix.timestamp;
      const { latitude, longitude } = fix.coords;
      const coordinate = { latitude, longitude };
      const initialRegion = { ...coordinate, latitudeDelta: 0.05, longitudeDelta: 0.05 };
      setRegion(initialRegion);
      setDriverLocation(coordinate);
      latestDriverLocationRef.current = coordinate;
      setStableRouteOrigin(coordinate);
      setLocated(true);
      await updateSupabaseLocation(latitude, longitude);
    })().catch(error => console.warn('Initial location unavailable', error));
    return () => { live = false; };
  }, [updateSupabaseLocation, locationAttempt, setStableRouteOrigin]);

  // --- Helpers ---

  const smoothHeading = (nextHeading: number | null | undefined) => {
    const normalized = typeof nextHeading === 'number' && nextHeading >= 0 && nextHeading < 360
      ? nextHeading : smoothedHeadingRef.current;
    let delta = normalized - smoothedHeadingRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    smoothedHeadingRef.current = (smoothedHeadingRef.current + delta * 0.25 + 360) % 360;
    if (delta) setHeading(smoothedHeadingRef.current);
    return smoothedHeadingRef.current;
  };

  const maybeUpdateDriverMarker = (coordinate: Coordinate, now: number) => {
    if (now - lastDriverMarkerUpdateRef.current < DRIVER_MARKER_UPDATE_INTERVAL_MS) return;
    lastDriverMarkerUpdateRef.current = now;
    setDriverLocation(coordinate);
  };

  const maybeRefreshRouteOrigin = (coordinate: Coordinate, now: number) => {
    if (appState !== 'driving' || !activeJob) return;

    const distanceFromRouteOrigin = getHaversineDistance(
      coordinate.latitude,
      coordinate.longitude,
      routeOriginRef.current.latitude,
      routeOriginRef.current.longitude
    );

    const elapsedSinceRefresh = now - lastRouteRefreshRef.current;

    // Route APIs are billable. Never refresh more than once per minute, even if
    // GPS updates arrive every few seconds. Force a refresh after five minutes
    // only when the collector has actually moved.
    if (shouldRefreshRoute(elapsedSinceRefresh, distanceFromRouteOrigin)) {
      setStableRouteOrigin(coordinate);
    }
  };

  const maybeSyncCollectorLocation = (coordinate: Coordinate, now: number) => {
    if (now - lastSupabaseSyncRef.current < SUPABASE_SYNC_INTERVAL_MS) return;
    lastSupabaseSyncRef.current = now;
    updateSupabaseLocation(coordinate.latitude, coordinate.longitude);
  };

  const isReturningFromBackground = useCollectorTracking({
    collectorId, jobId: activeJob?.id, state: appState, mode: navigationMode,
    onFailure: () => {
      arrival.clear();
      showToast(copy('gpsLost'));
    },
    onFix: (fix, resumed, now) => {
      const age = now - fix.timestamp;
      if (!activeJob || !Number.isFinite(age) || age > 15000 || age < -2000 || lastFix.current > fix.timestamp) return;
      const { latitude, longitude, accuracy, heading, speed } = fix.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        arrival.clear();
        return;
      }
      const coordinate = { latitude, longitude };
      const first = !lastFix.current;
      const previous = latestDriverLocationRef.current;
      const moved = latitude !== previous.latitude || longitude !== previous.longitude;
      lastFix.current = fix.timestamp;
      latestDriverLocationRef.current = coordinate;
      if (first) {
        setStableRouteOrigin(coordinate);
        setLocated(true);
        setPermission(true);
      }
      const stationary = speed == null || speed < 1;
      const bearing = smoothHeading(stationary ? null : heading);
      if (first || latitude !== driverLocation.latitude || longitude !== driverLocation.longitude) {
        maybeUpdateDriverMarker(coordinate, now);
      }
      if (resumed && (moved || now - lastSupabaseSyncRef.current >= SUPABASE_SYNC_INTERVAL_MS)) {
        lastSupabaseSyncRef.current = 0;
      }
      maybeSyncCollectorLocation(coordinate, now);
      if (appState !== 'driving') return;
      arrival.record(fix);
      if (navigationMode === 'external') {
        if (resumed) map?.animateCamera({ center: coordinate, zoom: 16, pitch: 0 });
        return;
      }
      if (accuracy == null || accuracy <= 0 || accuracy > 35) return;
      maybeRefreshRouteOrigin(coordinate, now);
      if (following && (moved || resumed || !stationary) && now - lastCameraUpdateRef.current >= CAMERA_UPDATE_INTERVAL_MS) {
        lastCameraUpdateRef.current = now;
        map?.animateCamera({
          center: coordinate, heading: northUpRef.current ? 0 : bearing,
          pitch: DRIVING_VIEW_CONFIG.pitch, zoom: DRIVING_VIEW_CONFIG.zoom, altitude: DRIVING_VIEW_CONFIG.altitude,
        }, { duration: CAMERA_UPDATE_INTERVAL_MS });
      }
      checkProgress(coordinate);
    },
  });

  const checkProgress = (coordinate: Coordinate) => {
    const steps = routeStepsRef.current;
    const next = drivingProgress(steps, currentStepIndexRef.current, coordinate);
    if (!next) return;
    const previous = lastTurnDistanceRef.current;
    const now = Date.now();
    if (next.index === currentStepIndexRef.current && previous !== null &&
        (Math.abs(previous - next.turnMeters) < TURN_DISTANCE_DELTA_M ||
         now - lastTurnDistanceUpdateRef.current < TURN_DISTANCE_UPDATE_INTERVAL_MS)) return;
    currentStepIndexRef.current = next.index;
    lastTurnDistanceRef.current = next.turnMeters;
    lastTurnDistanceUpdateRef.current = now;
    const step = steps[next.index];
    if (previous === null) {
      const course = stepBearing(step);
      if (course != null) {
        smoothedHeadingRef.current = course;
        setHeading(course);
        // A bearing-only animation can cancel the initial flight to the pickup city.
        if (guiding && following && !northUpRef.current) {
          map?.animateCamera({ ...DRIVING_VIEW_CONFIG, center: coordinate, heading: course }, { duration: 400 });
        }
      }
    }
    setNextTurn({
      instruction: stripHtml(step.html_instructions),
      upcoming: steps[next.index + 1],
      distance: next.turnMeters >= 1000 ? (next.turnMeters / 1000).toFixed(1) + ' km' : next.turnMeters + ' m',
      hint: next.index === steps.length - 1 ? 'toPickup' : 'toTurn',
      icon: getIconForManeuver(step.maneuver),
    });
    if (Number.isFinite(next.duration)) setRouteInfo({ distance: next.distance, duration: next.duration });
  };

  // --- Handlers ---

  // Search from a fresh Collector fix and keep selection separate from assignment.
  const handleSearchNow = async () => {
    if (!ready || appState !== 'idle' || routeCalculationInFlightRef.current) return;
    routeCalculationInFlightRef.current = true;
    setAppState('searching');
    const offerRetry = (title: string, message: string) => Alert.alert(title, message, [
      { text: t('common.close') }, { text: copy('retry'), onPress: () => void handleSearchNow() },
    ]);

    // 1. Get Current Location first
    let freshRegion = region;
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(copy('permission'), copy('allow'), [
          { text: t('common.cancel') }, { text: copy('settings'), onPress: () => void Linking.openSettings() },
        ]);
        setAppState('idle');
        routeCalculationInFlightRef.current = false;
        return;
      }

      const location = await getFreshSearchLocation();
      freshRegion = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05
      };
      setPermission(true);
      setLocated(true);
      lastFix.current = location.timestamp;
      smoothHeading(location.coords.heading);
      const freshCoordinate = { latitude: freshRegion.latitude, longitude: freshRegion.longitude };
      latestDriverLocationRef.current = freshCoordinate;
      setDriverLocation(freshCoordinate);
      setStableRouteOrigin(freshCoordinate);
      setRegion(freshRegion);
      if (map) map.animateToRegion(freshRegion, 1000);

      // Final sync before searching to ensure database is up to date
      await withPickupTimeout(updateSupabaseLocation(freshRegion.latitude, freshRegion.longitude));
    } catch (e) {
      console.log("Location Error:", e);
      routeCalculationInFlightRef.current = false;
      offerRetry(copy('noLocation'), copy('checkGps'));
      setAppState('idle');
      return;
    }

    try {
      const processedJobs = await withPickupTimeout(findNearbyCollectorJobs({
        collectorId,
        origin: freshRegion,
      }));

      if (processedJobs.length === 0) {
        offerRetry(copy('noJobs'), copy('noNearby'));
        setAppState('idle');
        return;
      }

      setAvailableJobs(processedJobs);

      // Resolve addresses for all jobs in parallel
      processedJobs.forEach(job => resolveAddressForJob(job));
      setRouteInfo(null);

      // Show contributor selection modal
      setAppState('request_received');
      setShowContributorListModal(true);

    } catch (err: unknown) {
      console.error("Search Error:", err);
      offerRetry(copy('loadError'), copy('checkNetwork'));
      setAppState('idle');
    } finally {
      routeCalculationInFlightRef.current = false;
    }
  };

  // Tapping a marker selects it in the request popup; item details open from the popup.
  const handleMarkerPress = (job: Job) => {
    setPreviewQueue(false);
    const neighbours = availableJobs.filter(other =>
      getHaversineDistance(job.latitude, job.longitude, other.latitude, other.longitude) < 30);
    if (neighbours.length > 1) {
      setNearbyChoices(neighbours.map(item => item.id));
      setShowContributorListModal(true);
      return;
    }
    setActiveJob(job);
    setRouteInfo(null);
    if (job.address === "Tap to view address") resolveAddressForJob(job);
  };

  const showToast = React.useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 1600);
  }, []);
  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  /** Adds jobs to the route queue, up to the route stop limit. Returns the jobs actually added. */
  const addJobsToQueue = (jobs: Job[]): Job[] => {
    const queuedIds = new Set(activeQueue.map((job: Job) => job.id));
    const candidates = jobs.filter((job) => !queuedIds.has(job.id));
    const routeStopLimit = getRouteStopLimit();
    const room = Math.max(0, routeStopLimit - activeQueue.length);
    const added = candidates.slice(0, room);

    if (added.length < candidates.length) {
      Alert.alert(
        copy('budget'),
        copy('limit', { n: routeStopLimit })
      );
    }
    if (added.length === 0) return [];

    const nextQueue = [...activeQueue, ...added];
    setActiveQueue(nextQueue);
    showToast(copy('added', { n: added.length, total: nextQueue.length }));
    return added;
  };

  const removeJobFromQueue = (job: Job) => {
    setActiveQueue((prev: Job[]) => prev.filter((j: Job) => j.id !== job.id));
    if (activeJob?.id === job.id) {
      setActiveJob(null);
      setRouteInfo(null);
    }
    showToast(copy('removed'));
  };

  const handleAddToQueue = () => {
    if (activeJob) addJobsToQueue([activeJob]);
  };

  const handleToggleQueueFromList = (job: Job) => {
    if (activeQueue.some((j: Job) => j.id === job.id)) removeJobFromQueue(job);
    else addJobsToQueue([job]);
  };

  const previewSelection = (queue: Job[]) => {
    setNearbyChoices([]);
    setShowContributorListModal(false);
    setPreviewQueue(queue.length > 0);
    setActiveJob(queue[0] ?? null);
    setRouteInfo(null);
  };

  /** Deselect the current contributor but keep the search results and route queue. */
  const handleCloseRequest = () => {
    setPreviewQueue(false);
    setActiveJob(null);
    setRouteInfo(null);
  };

  /** Leave the search: clears results and the route queue. */
  const handleEndSearch = () => {
    setPreviewQueue(false);
    setHistory([]);
    setLegs([]);
    setCompletedStops(0);
    setRouteTotal(0);
    setRouteMetrics(null);
    setShowFullQueueRoute(false);
    setShowContributorListModal(false);
    setActiveJob(null);
    setAvailableJobs([]);
    setActiveQueue([]);
    setRouteInfo(null);
    setAppState('idle');
  };

  useCollectorBackHandler(appState, handleEndSearch);

  // Claim only the current stop. Later stops are checked again when reached.
  const startRoute = async (jobs: Job[], continuing = false) => {
    if (routeCalculationInFlightRef.current || !collectorId || !jobs.length) return;
    if (!continuing && jobs.length > getRouteStopLimit()) {
      Alert.alert(copy('budget'), copy('limit', { n: getRouteStopLimit() }));
      return;
    }

    routeCalculationInFlightRef.current = true;
    setAppState('searching');
    let queue = jobs;
    let claiming = false;
    const choices = continuing ? jobs : availableJobs;
    try {
      let metrics = continuing ? routeMetrics : null;
      const overview = !continuing && shouldUseDistanceMatrix(jobs.length);
      if (overview) {
        const startPoint: Point = { id: 'start', ...latestDriverLocationRef.current };
        const result = await withPickupTimeout(solveRealTSP(startPoint, jobs, GOOGLE_MAPS_API_KEY, algorithmMode), 60000);
        queue = orderedStops(jobs, result.path);
        metrics = result.metrics;
      }

      const job = queue[0];
      setActiveQueue(queue);
      claiming = true;
      const claimed = await withPickupTimeout(claimPickup(job.id, collectorId));
      if (!claimed) {
        const remaining = queue.filter(item => item.id !== job.id);
        const available = choices.filter(item => item.id !== job.id);
        setAvailableJobs(available);
        setActiveQueue(remaining);
        setActiveJob(null);
        setRouteInfo(null);
        if (available.length || remaining.length) {
          setAppState('request_received');
          setShowContributorListModal(true);
        } else {
          handleEndSearch();
        }
        Alert.alert(copy('unavailable'), copy('review'));
        return;
      }

      setRouteTotal(previous => Math.max(previous, completedStops + queue.length));
      if (!continuing) {
        setMetricsScope(overview ? 'plan' : 'leg');
        setLegs([]);
      } else if (metricsScope === 'tail') {
        setMetricsScope('plan');
      } else if (metricsScope === 'leg') {
        metrics = null;
      }
      setRouteMetrics(metrics);
      setRouteInfo(null);
      setRouteFailed(false);
      routeStepsRef.current = [];
      currentStepIndexRef.current = 0;
      lastTurnDistanceRef.current = null;
      lastTurnDistanceUpdateRef.current = 0;
      setStableRouteOrigin(latestDriverLocationRef.current);
      setNextTurn(awaitingDirections);
      arrivalLock.current = false;
      setActiveJob(job);
      setShowFullQueueRoute(overview);
      setAvailableJobs([]);
      setAppState('navigating');
      if (continuing) Alert.alert(copy('complete'), copy('next', { address: pickupAddress(job) }));
    } catch (error) {
      setAppState('request_received');
      setAvailableJobs(choices);
      if (claiming) {
        // The server may have accepted the pickup already. Check ownership
        // before allowing a different assignment or another route calculation.
        setActiveJob(null);
        setAppState('idle');
        setAssignmentUncertain(true);
      } else if (shouldNotifyBillableApiError(error)) {
        Alert.alert(copy('budget'), copy('blocked'));
      } else {
        Alert.alert(copy('optimization'), copy('tryRoute'));
      }
      return;
    } finally {
      routeCalculationInFlightRef.current = false;
    }

  };

  const handleStartRoute = () => startRoute(routeSelection(activeQueue, activeJob));

  /** Reject the current contributor: drop it from the route and the map, keep the rest of the search. */
  const handleDeclineJob = () => {
    if (!activeJob) return;
    const remainingJobs = availableJobs.filter((j: Job) => j.id !== activeJob.id);
    const remainingQueue = activeQueue.filter((j: Job) => j.id !== activeJob.id);
    setActiveQueue(remainingQueue);
    setAvailableJobs(remainingJobs);
    setActiveJob(null);
    setRouteInfo(null);
    if (remainingJobs.length === 0 && remainingQueue.length === 0) handleEndSearch();
  };

  /**
   * Handles selection of a contributor from the modal list.
   * Sets the selected job as active and zooms the map to show both
   * the collector and the selected contributor.
   */
  const handleSelectContributor = (job: Job) => {
    setPreviewQueue(false);
    setNearbyChoices([]);
    setShowContributorListModal(false);
    setActiveJob(job);
  };

  const openingMaps = useRef(false);
  const openMapsNavigation = async () => {
    if (!activeJob || openingMaps.current) return;
    openingMaps.current = true;
    const destination = activeJob.latitude + ',' + activeJob.longitude;
    try {
      await saveBeforeHandoff('external');
      if (currentRoute.current !== routeIdentity) return;
      try {
        await Linking.openURL('google.navigation:q=' + destination + '&mode=d');
      } catch {
        await Linking.openURL('https://www.google.com/maps/dir/?api=1&destination=' + destination + '&travelmode=driving&dir_action=navigate');
      }
      if (currentRoute.current !== routeIdentity) return;
      arrivalLock.current = false;
      setShowFullQueueRoute(false);
      setFollowing(true);
      setNavigationMode('external');
      setAppState('driving');
    } catch {
      if (currentRoute.current !== routeIdentity) return;
      // Both launch attempts failed. Keep the assigned trip available in-app.
      startInternal();
      showToast(copy('fallback'));
    } finally {
      openingMaps.current = false;
    }
  };

  const recenter = (toggle = false) => {
    if (toggle) {
      northUpRef.current = !northUpRef.current;
      setNorthUp(northUpRef.current);
    }
    setFollowing(true);
    if (!located) return;
    map?.animateCamera({
      center: latestDriverLocationRef.current,
      heading: northUpRef.current ? 0 : smoothedHeadingRef.current,
      pitch: DRIVING_VIEW_CONFIG.pitch,
      zoom: DRIVING_VIEW_CONFIG.zoom,
      altitude: DRIVING_VIEW_CONFIG.altitude,
    }, { duration: 500 });
  };

  // Reacquire the driver when a saved trip opens, even before the car moves.
  useEffect(() => {
    if (appState !== 'driving' || !located || !map) return;
    map.setCamera({
      center: latestDriverLocationRef.current,
      ...(navigationMode === 'internal' ? {
        ...DRIVING_VIEW_CONFIG, heading: northUpRef.current ? 0 : smoothedHeadingRef.current,
      } : { pitch: 0, heading: 0, zoom: 16 }),
    });
  }, [appState, navigationMode, located, focusId, map]);

  const startInternal = () => {
    if (currentRoute.current !== routeIdentity) return;
    arrivalLock.current = false;
    setShowFullQueueRoute(false);
    setStableRouteOrigin(latestDriverLocationRef.current);
    setNavigationMode('internal');
    setAppState('driving');
    if (routeStepsRef.current.length) checkProgress(latestDriverLocationRef.current);
    else setNextTurn(awaitingDirections);
    setFollowing(true);
  };

  const handleStartRide = () => {
    Alert.alert(t('collector.startNav'), t('collector.chooseNav'), [
      { text: copy('google'), onPress: openMapsNavigation },
      { text: copy('useInternal'), onPress: startInternal, style: "default" },
      { text: t('common.cancel'), style: "cancel" }
    ]);
  };

  function handleArrived() {
    if (!activeJob || hasPendingWeightConfirmation || arrivalLock.current || currentRoute.current !== routeIdentity) return;
    if (appState !== 'driving' || !arrival.canConfirm()) {
      showToast(appState !== 'driving' ? copy('startFirst') : copy('nearGps'));
      return;
    }
    arrivalLock.current = true;
    setOverviewOpen(false);
    setAppState('arrived');
  }


  const callContributor = () => {
    const number = activeJob?.phoneNumber?.replace(/[\s()-]/g, '');
    if (!number || !/^\+?\d+$/.test(number)) {
      Alert.alert(t('collector.call'), t('collector.noPhone'));
      return;
    }
    Linking.openURL('tel:' + number).catch(() => Alert.alert(t('collector.call'), t('collector.dialError')));
  };

  const chatWithContributor = () => {
    if (!activeJob) return;
    if (isRoutingTestStop(activeJob.id)) {
      Alert.alert(t('collector.testStop'), t('collector.testContact'));
      return;
    }
    setIsChatOpen(true);
  };

  const handleFinishJob = (receipt: Transaction) => {
    if (receipt.contributor_id !== activeJob?.id || receipt.collector_id !== collectorId) return;
    const remaining = activeQueue.filter(job => job.id !== receipt.contributor_id);
    setIssue(undefined);
    setLastTransaction(receipt);
    setOverviewOpen(false);
    setHistory(previous => [
      ...Array.from({ length: completedStops }, (_, i) => previous[i] || copy('stop', { n: i + 1 })),
      pickupAddress(activeJob),
    ]);
    setCompletedStops(count => count + 1);
    setActiveQueue(remaining);
    setActiveJob(null);
    setRouteInfo(null);
    if (remaining.length) {
      void startRoute(remaining, true);
    } else {
      setAvailableJobs([]);
      setRouteMetrics(null);
      setShowFullQueueRoute(false);
      setAppState('completed');
    }
  };

  const routeIdentity = JSON.stringify([appState, activeJob?.id, activeQueue.map(job => job.id)]);
  const currentRoute = useRef(routeIdentity);
  React.useLayoutEffect(() => { currentRoute.current = routeIdentity; }, [routeIdentity]);
  const editQueue = async (mode: AlgorithmMode, skip?: Job) => {
    if (routeCalculationInFlightRef.current || !activeJob || activeQueue[0]?.id !== activeJob.id
      || !onTrip || hasPendingWeightConfirmation || currentRoute.current !== routeIdentity) return;
    const upcoming = activeQueue.slice(1);
    if (skip && !upcoming.some(job => job.id === skip.id)) return;
    if (!skip && (!shouldUseDistanceMatrix(upcoming.length) || activeQueue.length > getRouteStopLimit())) {
      Alert.alert(copy('unchanged'), copy('needTwo'));
      return;
    }
    routeCalculationInFlightRef.current = true;
    setEditingRoute(true);
    try {
      const ids = skip ? [activeJob.id, skip.id] : activeQueue.map(job => job.id);
      const ownership = await withPickupTimeout(verifyQueue(ids, collectorId));
      if (currentRoute.current !== routeIdentity) return;
      if (ownership === 'lost') {
        setOverviewOpen(false);
        setAppState('idle');
        setActiveJob(null);
        setRouteInfo(null);
        setRouteMetrics(null);
        Alert.alert(copy('changed'), copy('recheck'));
        retryRestore();
        return;
      }
      if (ownership === 'assigned' || (!skip && ownership !== 'valid')) {
        Alert.alert(copy('unchanged'), ownership === 'assigned'
          ? copy('locked')
          : copy('missing'));
        return;
      }
      if (skip) {
        setActiveQueue(queue => queue.filter(job => job.id !== skip.id));
        setShowFullQueueRoute(false);
        setRouteMetrics(null);
        setMetricsScope('leg');
        setLegs(previous => previous.filter(leg => leg.id === activeJob.id));
        setRouteTotal(total => Math.max(completedStops + upcoming.length, total - 1));
      } else {
        // The accepted destination is fixed. Only its successors participate in the solver.
        const start = { id: 'start', latitude: activeJob.latitude, longitude: activeJob.longitude };
        const result = await withPickupTimeout(solveRealTSP(start, upcoming, GOOGLE_MAPS_API_KEY, mode), 60000);
        if (currentRoute.current !== routeIdentity) return;
        const order = orderedStops(upcoming, result.path);
        setActiveQueue(queue => [queue[0], ...order.map(item => queue.find(job => job.id === item.id) ?? item)]);
        setRouteMetrics(result.metrics);
        setMetricsScope('tail');
        setLegs(previous => previous.filter(leg => leg.id === activeJob.id));
        selectAlgorithmMode(mode);
        setShowFullQueueRoute(appState === 'navigating');
        showToast(copy('reordered'));
        setOverviewOpen(false);
      }
    } catch (error) {
      if (shouldNotifyBillableApiError(error)) Alert.alert(copy('budget'), copy('blocked'));
      else Alert.alert(copy('unchanged'), copy('editError'));
    } finally {
      routeCalculationInFlightRef.current = false;
      setEditingRoute(false);
    }
  };

  const handleRouteReady = (directions: DirectionsLeg[]) => {
    if (!activeJob || !directions.length || activeQueue[0]?.id !== activeJob.id) return;
    const next = directions.map((leg, index) => ({
      id: activeQueue[index]?.id, distance: (leg.distance?.value ?? NaN) / 1000,
      duration: (leg.duration?.value ?? NaN) / 60,
    }));
    if (next.some(leg => !leg.id || !Number.isFinite(leg.duration) || !Number.isFinite(leg.distance))) return;
    setRouteFailed(false);
    setRouteInfo({ distance: next[0].distance, duration: next[0].duration });
    const steps = directions[0].steps;
    routeStepsRef.current = Array.isArray(steps) ? steps.filter(validStep) : [];
    currentStepIndexRef.current = 0;
    lastTurnDistanceRef.current = null;
    if (appState === 'driving' && navigationMode === 'internal') checkProgress(latestDriverLocationRef.current);
    setLegs(previous => {
      const start = previous.findIndex(leg => leg.id === activeJob.id);
      return next.length === 1 && start >= 0 ? [...next, ...previous.slice(start + 1)] : next;
    });
  };

  const focusRoute = (job?: Job) => {
    setFollowing(false);
    setOverviewOpen(false);
    if (job) {
      map?.animateCamera({ center: { latitude: job.latitude, longitude: job.longitude }, heading: 0, pitch: 0, zoom: 17 });
    } else {
      map?.fitToCoordinates([latestDriverLocationRef.current, ...activeQueue.map(({ latitude, longitude }) => ({ latitude, longitude }))],
        { animated: true, edgePadding: { top: 100, right: 110, bottom: appState === 'driving' ? (navigationMode === 'external' ? 300 : 180) : 50, left: 50 } });
    }
  };

  const roadTrip = remainingTrip(activeQueue.map(job => job.id), legs.map(leg =>
    leg.id === activeJob?.id && routeInfo ? { ...leg, ...routeInfo } : leg));
  const trip = roadTrip ?? (metricsScope === 'tail' && routeInfo && routeMetrics ? {
    distance: routeInfo.distance + routeMetrics.distance / 1000,
    duration: routeInfo.duration + routeMetrics.duration / 60,
  } : null);
  const sheetHeight = appState === 'arrived' ? arrivalHeight
    : appState === 'navigating' || appState === 'request_received' ? panelHeight : 0;
  const compactTools = sheetHeight > 0 && height - sheetHeight - insets.top < 310;
  const handleMapTypeToggle = () => setMapType((prev: MapType) => (prev === 'standard' ? 'satellite' : prev === 'satellite' ? 'hybrid' : 'standard'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <CollectorMapLayer
        onReady={setMap}
        bottomInset={insets.bottom}
        colors={colors}
        height={height}
        arrivalHeight={arrivalHeight}
        mapType={mapType}
        region={region}
        permission={permission}
        located={located}
        driverLocation={driverLocation}
        routeOrigin={routeOrigin}
        appState={appState}
        navigationMode={navigationMode}
        activeJob={activeJob}
        availableJobs={availableJobs}
        activeQueue={activeQueue}
        completedStops={completedStops}
        algorithmMode={algorithmMode}
        heading={heading}
        panelHeight={panelHeight}
        googleMapsApiKey={GOOGLE_MAPS_API_KEY}
        showFullQueueRoute={showFullQueueRoute}
        onMarkerPress={handleMarkerPress}
        onRouteReady={handleRouteReady}
        onRouteMetricsReady={handleRouteMetricsReady}
        onPan={() => setFollowing(false)}
        retry={routeRetry}
        onRouteError={onRouteError}
      />

      {!located && onTrip && (
        <TouchableOpacity
          style={{ position: 'absolute', top: insets.top + (guiding ? 168 : 12), left: 16, backgroundColor: '#334155', borderRadius: 16, padding: 12 }}
          onPress={() => setLocationAttempt(value => value + 1)}
        >
          <Text style={{ color: '#FFF' }}>{copy('gpsRetry')}</Text>
        </TouchableOpacity>
      )}
      {routeFailed && onTrip && (
        <TouchableOpacity
          style={{ position: 'absolute', top: insets.top + (appState === 'driving' && navigationMode === 'internal' ? 194 : 14),
            left: 16, backgroundColor: '#7C2D12', borderRadius: 18, padding: 12 }}
          onPress={() => { setRouteFailed(false); setRouteRetry(value => value + 1); }}
        >
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{copy('routeRetry')}</Text>
        </TouchableOpacity>
      )}
      {overviewOpen && onTrip && !hasPendingWeightConfirmation && (
        <RouteOverview
          queue={activeQueue} completed={completedStops} total={progress.total} history={history}
          trip={trip}
          origin={located ? driverLocation : null}
          busy={editingRoute}
          onClose={() => setOverviewOpen(false)}
          onFocus={focusRoute}
          onSkip={job => Alert.alert(copy('skipQuestion'), pickupAddress(job), [
            { text: t('common.cancel') }, { text: copy('skip'), onPress: () => void editQueue(algorithmMode, job) },
          ])}
          onOptimize={() => void editQueue(algorithmMode)}
        />
      )}
      <ChatModal
        key={activeJob?.id}
        visible={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        messages={messages}
        currentUserId={collectorId}
        onSendMessage={handleSendMessage}
      />
      {activeJob && isWeightModalOpen && (
        <WeightVerificationModal
          visible
          job={activeJob}
          progress={progress}
          onClose={() => { if (!hasPendingWeightConfirmation) setIsWeightModalOpen(false); }}
          actualWeight={actualWeight}
          onWeightChange={setActualWeight}
          phase={phase}
          onSubmit={() => { void submitWeight(activeJob.id); }}
          onCancel={cancelWeightConfirmation}
          waitingForConfirmation={!!currentTransactionId}
        />
      )}


      <JobDetailModal
        visible={showDetailModal}
        job={activeJob}
        onClose={() => setShowDetailModal(false)}
        onProcess={() => {
          setShowDetailModal(false);
          handleAddToQueue();
        }}
        onReject={() => {
          setShowDetailModal(false);
          handleDeclineJob();
        }}
      />

      <InnovationVisualizerModal
        visible={showInnovationModal}
        onClose={() => setShowInnovationModal(false)}
        routeMetrics={routeMetrics}
      />

      <ContributorListModal
        visible={showContributorListModal}
        colors={colors}
        isDark={isDark}
        availableJobs={listedJobs}
        activeQueue={activeQueue}
        // Closing the list only hides it; markers stay and the bottom bar can reopen it.
        onClose={() => { setNearbyChoices([]); setShowContributorListModal(false); }}
        onSelectContributor={handleSelectContributor}
        onToggleQueue={handleToggleQueueFromList}
        onDone={() => previewSelection(activeQueue)}
        onAddAll={() => previewSelection([...activeQueue, ...addJobsToQueue(listedJobs)])}
      />

      {/* Top Right Utility Buttons */}
      <View style={[styles.topRightButtons, guiding ? { bottom: insets.bottom + 240, right: 14 }
        : compactTools ? { top: insets.top + 10, flexDirection: 'row' } : { top: 60 + insets.top }]}>
        {appState !== 'driving' && (
          <>
            <TouchableOpacity style={[styles.floatingCircleBtn, { backgroundColor: colors.card }]} accessibilityLabel={copy('layers')} onPress={handleMapTypeToggle}>
              <Ionicons name="layers" size={24} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityLabel={copy('center')} style={[styles.floatingCircleBtn, { backgroundColor: colors.card }]} onPress={() => {
              if (map) {
                map.animateToRegion({ ...region, ...latestDriverLocationRef.current }, 500);
              }
            }}>
              <Ionicons name="navigate" size={24} color={colors.text} />
            </TouchableOpacity>
          </>
        )}

        {!guiding && (appState === 'driving' || appState === 'arrived') && !hasPendingWeightConfirmation && (
          <TouchableOpacity accessibilityLabel={copy('overview')} style={[styles.floatingCircleBtn, { backgroundColor: colors.card }]} onPress={() => setOverviewOpen(true)}>
            <Ionicons name="list" size={26} color={colors.text} />
          </TouchableOpacity>
        )}
        {/* EcoBot / AI Trigger Button */}
        <View style={{ alignItems: 'flex-end' }}>
          {showSafetyTooltip && (
            <TouchableOpacity
              activeOpacity={0.9}
              style={[styles.safetyTooltip, { backgroundColor: colors.card },
                compactTools && { position: 'absolute', top: 54, right: 0, width: 190 }]}
              onPress={() => {
                setShowSafetyTooltip(false);
                setIsEcoBotOpen(true);
              }}
            >
              <Text style={[styles.safetyTooltipText, { color: colors.text }]}>{tooltipText}</Text>
              {!compactTools && <View style={[styles.tooltipArrow, { borderTopColor: colors.card }]} />}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            accessibilityLabel="EcoBot"
            style={[styles.floatingCircleBtn, { backgroundColor: colors.card }, guiding && { width: 50, height: 50, backgroundColor: '#0D1B2B' }]}
            onPress={() => {
              setShowSafetyTooltip(false);
              setInitialEcoBotMsg(undefined);
              setIsEcoBotOpen(true);
            }}
          >
            {guiding ? <Ionicons name="sparkles" size={24} color="#81E6AE" /> : <Text style={{ fontSize: 24 }}>🤖</Text>}
          </TouchableOpacity>
        </View>
      </View>
      {(!ready || assignmentUncertain) && (
        <View style={[styles.idleOverlay, { paddingBottom: insets.bottom + 104 }]} pointerEvents="box-none">
          <TouchableOpacity
            disabled={!failed && !assignmentUncertain}
            style={[styles.searchButtonGradient, { backgroundColor: colors.primary }]}
            onPress={() => {
              setAssignmentUncertain(false);
              retryRestore();
            }}
          >
            <Text style={[styles.searchButtonText, { color: colors.textInverse }]}>
              {assignmentUncertain ? copy('retryClaim') : outsideRadius ? copy('tooFar') : failed ? copy('restore') : copy('checking')}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {ready && !assignmentUncertain && appState === 'idle' && (
        <View style={[styles.idleOverlay, { paddingBottom: insets.bottom + 104 }]} pointerEvents="box-none">
          <TouchableOpacity onPress={handleSearchNow} activeOpacity={0.8}>
            <LinearGradient
              colors={isDark ? ['#81E6AE', '#66BB6A'] : ['#087956', '#064E3B']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.searchButtonGradient}
            >
              <Ionicons name="search" size={20} color={colors.textInverse} style={{ marginRight: 8 }} />
              <Text style={[styles.searchButtonText, { color: colors.textInverse }]}>{t('collector.searchNow')}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}
      {appState === 'searching' && <SearchingPanel planning={!!activeJob || activeQueue.length > 0} bottomInset={insets.bottom} />}
      {appState === 'request_received' && activeJob && (
        <CollectorRequestPopup
          onHeight={setPreviewHeight}
          colors={colors}
          isDark={isDark}
          bottom={previewBottom}
          activeJob={activeJob}
          activeQueue={activeQueue}
          routeInfo={routeInfo}
          algorithmMode={algorithmMode}
          algoToggleWidth={algoToggleWidth}
          algoThumbX={algoThumbX}
          algorithmModeRef={algorithmModeRef}
          algoToggleWidthRef={algoToggleWidthRef}
          algorithmModeSwipeResponder={algorithmModeSwipeResponder}
          t={t}
          setAlgoToggleWidth={setAlgoToggleWidth}
          setAlgoThumbX={setAlgoThumbX}
          selectAlgorithmMode={selectAlgorithmMode}
          onShowDetail={() => setShowDetailModal(true)}
          onAddToQueue={handleAddToQueue}
          onStartRoute={handleStartRoute}
          onClose={handleCloseRequest}
          onRemoveFromQueue={() => removeJobFromQueue(activeJob)}
          onShowList={availableJobs.length > 0 ? () => setShowContributorListModal(true) : undefined}
        />
      )}
      {appState === 'request_received' && !activeJob && !showContributorListModal && (
        <View
          onLayout={event => setPreviewHeight(event.nativeEvent.layout.height)}
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: previewBottom,
            flexDirection: 'row',
            gap: 10,
            padding: 10,
            borderRadius: 20,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <TouchableOpacity
            onPress={() => setShowContributorListModal(true)}
            style={{ flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', borderWidth: 1, borderColor: colors.primary }}
          >
            <Text style={{ color: colors.primary, fontWeight: '800' }}>{copy('list')} ({availableJobs.length})</Text>
          </TouchableOpacity>
          {activeQueue.length > 0 && (
            <TouchableOpacity
              onPress={handleStartRoute}
              style={{ flex: 1.4, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: colors.primary }}
            >
              <Text style={{ color: colors.textInverse, fontWeight: '800', textAlign: 'center' }}>{copy('navigateAll', { n: activeQueue.length })}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={handleEndSearch} style={{ paddingVertical: 14, paddingHorizontal: 12, justifyContent: 'center' }}>
            <Ionicons name="close" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      )}
      {toastMessage && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: insets.top + (guiding ? 166 : 12),
            alignSelf: 'center',
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 20,
            backgroundColor: 'rgba(15, 23, 42, 0.88)',
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{toastMessage}</Text>
        </View>
      )}
      {appState === 'navigating' && activeJob && (
        <NavigationOverviewPanel
          onOverview={() => setOverviewOpen(true)}
          metricsScope={metricsScope}
          onHeight={setOverviewHeight}
          bottomInset={insets.bottom}
          colors={colors}
          isDark={isDark}
          activeJob={activeJob}
          currentStop={progress.current}
          totalStops={progress.total}
          routeInfo={routeInfo}
          routeMetrics={routeMetrics}
          algorithmMode={algorithmMode}
          ecoExplanation={t('home.ecoExplanation')}
          onShowInnovation={() => setShowInnovationModal(true)}
          onCall={callContributor}
          onChat={chatWithContributor}
          onStartRide={handleStartRide}
        />
      )}
      {appState === 'driving' && navigationMode === 'external' && (
        <TripInProgressPanel
          bottomInset={insets.bottom}
          colors={colors}
          isReturningFromBackground={isReturningFromBackground}
          arrival={arrival}
          onArrived={handleArrived}
          address={activeJob ? pickupAddress(activeJob) : ''}
          progress={progress}
          onInternal={startInternal}
          onOpenMaps={openMapsNavigation}
        />
      )}
      {guiding && (
        <InternalDrivingOverlay
          topInset={insets.top}
          bottomInset={insets.bottom}
          arrival={arrival}
          following={following}
          green={algorithmMode === 'green'}
          address={activeJob ? pickupAddress(activeJob) : ''}
          onOverview={() => setOverviewOpen(true)}
          onExit={() => Alert.alert(copy('exitQuestion'), copy('keepJob'), [
            { text: copy('keepDriving'), style: 'cancel' },
            { text: copy('exit'), onPress: () => setAppState('navigating') },
          ])}
          nextTurn={routeFailed ? { ...awaitingDirections, instruction: copy('noRoute'), subInstruction: copy('update') } : {
            ...nextTurn, instruction: nextTurn.instruction || copy('directions'), subInstruction: copy(nextTurn.hint),
          }}
          nextStepInstruction={nextTurn.upcoming ? stripHtml(nextTurn.upcoming.html_instructions || copy('arrive')) : undefined}
          routeInfo={routeInfo}
          northUp={northUp}
          onCompass={() => recenter(true)}
          onRecenter={() => recenter()}
          onArrived={handleArrived}
        />
      )}
      {appState === 'arrived' && activeJob && !hasPendingWeightConfirmation && (
        <ArrivalPanel
          bottomInset={insets.bottom}
          job={activeJob}
          progress={progress}
          issue={issue}
          onIssue={setIssue}
          onHeight={setArrivalHeight}
          onCall={callContributor}
          onChat={chatWithContributor}
          onNavigate={handleStartRide}
          onWeigh={openWeightReview}
        />
      )}
      {appState === 'completed' && (
        <CompletedScreen
          colors={colors}
          isDark={isDark}
          lastTransaction={lastTransaction}
          onDone={() => {
            setLastTransaction(null);
            handleEndSearch();
          }}
        />
      )}
      {appState === 'idle' && (
        <View style={[
          styles.bottomNav,
          {
            bottom: insets.bottom + 10,
            backgroundColor: isDark ? 'rgba(30, 32, 30, 0.95)' : 'rgba(255, 255, 255, 0.95)',
            borderColor: colors.border
          }
        ]}>
          <TouchableOpacity style={styles.navItem}>
            <Ionicons name="home" size={24} color={colors.primary} />
            <Text style={[styles.navLabel, { color: colors.primary }]}>{t('tabs.home')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => router.push("/(tabs)/earnings")}>
            <Ionicons name="wallet-outline" size={24} color={colors.textSecondary} />
            <Text style={[styles.navLabel, { color: colors.textSecondary }]}>{t('tabs.earnings')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.navItem} onPress={() => router.push("/(tabs)/account")}>
            <Ionicons name="person-outline" size={24} color={colors.textSecondary} />
            <Text style={[styles.navLabel, { color: colors.textSecondary }]}>{t('tabs.account')}</Text>
          </TouchableOpacity>
        </View>
      )}



      <EcoBot
        visible={isEcoBotOpen}
        onClose={() => setIsEcoBotOpen(false)}
        initialMessage={initialEcoBotMsg}
        userStats={{
          points: balance,
          savedCO2: (totalWeight * GameMechanics.POINTS.CO2_PER_KG).toFixed(1),
          recycled: totalWeight.toFixed(1)
        }}
        onViewProfile={() => {
          setIsEcoBotOpen(false);
          router.push("/(tabs)/account");
        }}
        onOpenCart={() => {
          setIsEcoBotOpen(false);
          router.push("/(tabs)/earnings");
        }}
        onTrack={() => {
          setIsEcoBotOpen(false);
          if (map) map.animateToRegion({ ...region, ...latestDriverLocationRef.current }, 500);
        }}
        onOptimizeRoute={(mode) => {
          setIsEcoBotOpen(false);
          if (onTrip && !hasPendingWeightConfirmation) void editQueue(mode);
          else if (onTrip) Alert.alert(copy('pending'), copy('finishFirst'));
          else selectAlgorithmMode(mode);
        }}
        onMarkArrived={() => {
          setIsEcoBotOpen(false);
          if (appState === 'driving') handleArrived();
          else showToast(appState === 'arrived' ? copy('already') : copy('startFirst'));
        }}
      />
    </SafeAreaView>
  );
}
