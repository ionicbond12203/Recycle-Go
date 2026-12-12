import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, AppState, AppStateStatus, Dimensions, Linking, Text, TouchableOpacity, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MapView, { type MapMarker } from 'react-native-maps';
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
import { setBackgroundCollectorId, startBackgroundLocationTracking, stopBackgroundLocationTracking } from '../../lib/backgroundLocation';
import {
  fetchGoogleDirections,
  getRouteStopLimit,
  shouldNotifyBillableApiError,
  shouldUseDistanceMatrix,
} from '../../lib/googleApiCostGuard';
import { shouldRefreshRoute } from '../../lib/routeRefreshPolicy';
import { type PickupIssue, type StoredLeg, orderedStops, remainingTrip, pickupAddress, isRoutingTestStop, routeSelection, stopProgress } from '../../domain/collector/pickupRoute';
import { withPickupTimeout } from '../../services/collector/pickupTimeout';
import { verifyQueue, claimPickup, findNearbyCollectorJobs } from '../../services/collector/collectorJobsService';
import { CollectorAppState, Job, MapType, Transaction } from '../../types';
import type { AlgorithmMode, DirectionsLeg, Coordinate, NavigationMode, NextTurn, RouteStep } from '../../types/collector';


// --- Configuration ---
/** Google Maps API Key from environment variables. Essential for MapView and Directions API. */
const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY!;
const { height } = Dimensions.get('window');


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
  const mapRef = useRef<MapView>(null);
  const collectorMarkerRef = useRef<MapMarker>(null);
  const { colors, isDark } = useTheme();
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

  /** Current map viewport region. Updates on user interaction or location changes. */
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
  const followCamera = useRef(true);
  const [completedStops, setCompletedStops] = useState(0);
  const [arrivalHeight, setArrivalHeight] = useState(0);
  const [issue, setIssue] = useState<PickupIssue>();
  const atPickup = useRef(false);
  atPickup.current = appState === 'arrived';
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
  /** Subscription object for high-frequency location tracking. */
  const [locationSubscription, setLocationSubscription] = useState<Location.LocationSubscription | null>(null);

  // --- Driving UI State ---
  /** Stores the next navigation instruction to display to the driver. */
  const [nextTurn, setNextTurn] = useState<NextTurn>({
    instruction: "Ready to start",
    subInstruction: "Head towards pickup",
    distance: "0 m",
    icon: "navigation"
  });

  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const handleRouteMetricsReady = React.useCallback((newMetrics: RouteMetrics) => {
    // Drawn-route metrics only fill in when no solver result exists (single-job accept).
    // After route optimisation, keep the solver's metrics for both modes so distance,
    // duration, elevation gain and energy saved are all measured the same way
    // (matching the [ALGO-BENCHMARK] logs). The drawn routes sample elevation at
    // different resolutions per mode, so their values are not comparable.
    setRouteMetrics(prev => prev ?? newMetrics);
  }, []);
  const [showInnovationModal, setShowInnovationModal] = useState(false);
  const handleBillableRouteError = React.useCallback((error: unknown) => {
    console.error('Billable route request failed:', error);
    if (shouldNotifyBillableApiError(error)) {
      Alert.alert(
        'Google API cost protection',
        error instanceof Error ? error.message : 'This route refresh was blocked to protect the session budget.'
      );
    }
  }, []);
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
  const { isChatOpen, setIsChatOpen, messages, handleSendMessage } = useCollectorChat(activeJob, collectorId);
  const { balance, totalWeight } = useCollectorStats(collectorId);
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
  const onTrip = appState === 'navigating' || appState === 'driving' || appState === 'arrived';
  const { resolveAddressForJob, ready, failed, retryRestore } = useCollectorJobs({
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
        setRouteMetrics(saved?.metrics ?? null);
        setShowFullQueueRoute(!!saved?.overview && !arrived);
        setAppState(arrived ? 'arrived' : 'navigating');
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
  const panelHeight = appState === 'navigating' ? overviewHeight : 120 + insets.bottom + (activeJob ? previewHeight : 76);
  const fitPoints = useRef<Job[]>([]);
  fitPoints.current = appState === 'navigating' && showFullQueueRoute ? activeQueue
    : activeJob ? [activeJob] : availableJobs;
  const focusId = activeJob?.id;
  useEffect(() => {
    if (appState !== 'request_received' && appState !== 'navigating') return;
    const frame = requestAnimationFrame(() => {
      const points = fitPoints.current;
      if (!points.length) return;
      mapRef.current?.fitToCoordinates(
        [latestDriverLocationRef.current, ...points.map(({ latitude, longitude }) => ({ latitude, longitude }))],
        { edgePadding: { top: 88, right: 84, bottom: 44, left: 44 }, animated: true }
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [appState, focusId, panelHeight, showFullQueueRoute]);

  // --- AppState tracking ---
  /** Tracks if app is returning from background to defer heavy operations */
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const handleArrivedRef = useRef<() => void>(() => undefined);
  const trackingActionsRef = useRef<{
    startInternal: () => Promise<void>;
    startExternal: () => Promise<void>;
    stop: () => void;
  }>({
    startInternal: async () => {},
    startExternal: async () => {},
    stop: () => {},
  });
  const [isReturningFromBackground, setIsReturningFromBackground] = useState(false);

  // --- Effects ---

  /**
   * Effect: AppState Listener for External Navigation
   * 
   * When using external Google Maps, the app goes to background.
   * On returning, this effect:
   * 1. Detects the foreground transition
   * 2. Sets a flag to defer heavy re-renders
   * 3. Immediately syncs location to Supabase when returning to foreground
   */
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (nextAppState: AppStateStatus) => {
      // Detect transition from background to active
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        // If we were in external driving mode, sync location immediately
        if ((appState === 'driving' || appState === 'navigating') && navigationMode === 'external') {
          console.log('App returning from background (external nav) - syncing location');
          setIsReturningFromBackground(true);

          // Immediately get and sync current location
          try {
            const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
            const { latitude, longitude } = location.coords;
            const coordinate = { latitude, longitude };
            latestDriverLocationRef.current = coordinate;
            setDriverLocation(coordinate);
            setRegion((prev: typeof region) => ({ ...prev, ...coordinate }));
            await updateSupabaseLocation(latitude, longitude);
            console.log('Location synced after returning from Google Maps:', latitude, longitude);

            // Check if arrived near contributor when returning to foreground
            if (activeJob) {
              const distToContributor = getHaversineDistance(latitude, longitude, activeJob.latitude, activeJob.longitude);
              if (distToContributor < 150) {
                console.log(`Arrived near contributor (${Math.round(distToContributor)}m) on returning from background.`);
                handleArrivedRef.current();
              }
            }
          } catch (e) {
            console.log('Failed to sync location on foreground:', e);
          }

          // Defer UI settling
          setTimeout(() => {
            setIsReturningFromBackground(false);
          }, 300);
        }
      }
      appStateRef.current = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, [activeJob, appState, navigationMode, updateSupabaseLocation]);

  /**
   * Effect: Location Permission & Initial Position
   * 
   * Requests foreground location permission on mount.
   * If granted, fetches current location and centers the map.
   */
  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission to access location was denied');
        return;
      }
      setPermission(true);

      try {
        let location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest, mayShowUserSettingsDialog: true });
        const initialRegion = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        };
        setRegion(initialRegion);
        setDriverLocation({ latitude: initialRegion.latitude, longitude: initialRegion.longitude });
        setRouteOrigin({ latitude: initialRegion.latitude, longitude: initialRegion.longitude });
        latestDriverLocationRef.current = { latitude: initialRegion.latitude, longitude: initialRegion.longitude };
        routeOriginRef.current = { latitude: initialRegion.latitude, longitude: initialRegion.longitude };

        if (mapRef.current && !atPickup.current) {
          mapRef.current.animateToRegion(initialRegion, 1000);
        }

        // Initial location upload to Supabase
        await updateSupabaseLocation(location.coords.latitude, location.coords.longitude);
        console.log("Initial location synced to Supabase on mount");
      } catch (error) {
        console.log("Error getting initial location:", error);
        // Fallback to a default location or just don't crash
      }
    })();
  }, [updateSupabaseLocation]);

  /**
   * Effect: Location Tracking Toggle
   * 
   * Monitors `appState` and `navigationMode` to decide tracking behavior.
   * - 'internal' driving: foreground high-frequency tracking with camera
   * - 'external' driving: BACKGROUND location tracking (works when app is in background)
   * - 'navigating'/'arrived': foreground tracking for Supabase sync
   */
  useEffect(() => {
    // Set collector ID for background task
    if (collectorId) {
      setBackgroundCollectorId(collectorId);
    }

    // Sync location whenever collector is on an active job
    if (appState === 'navigating' || appState === 'driving' || appState === 'arrived') {
      if (appState === 'driving' && navigationMode === 'internal') {
        // Full foreground tracking with camera updates
        stopBackgroundLocationTracking();
        trackingActionsRef.current.startInternal();
      } else if (appState === 'driving' && navigationMode === 'external') {
        // BACKGROUND tracking for Google Maps navigation
        trackingActionsRef.current.stop();
        startBackgroundLocationTracking().then(success => {
          if (success) {
            console.log('Background location tracking enabled');
          } else {
            // Fallback to foreground tracking
            console.log('Background tracking failed, using foreground fallback');
            trackingActionsRef.current.startExternal();
          }
        });
      } else {
        // navigating or arrived: foreground tracking
        // Also do an immediate one-shot location sync so contributor can see collector
        // position right after acceptance (before the watcher fires its first update)
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
          .then(loc => updateSupabaseLocation(loc.coords.latitude, loc.coords.longitude))
          .catch(e => console.log('Immediate navigating sync failed:', e));
        trackingActionsRef.current.startExternal();
      }
    } else {
      trackingActionsRef.current.stop();
      stopBackgroundLocationTracking();
    }

    return () => {
      trackingActionsRef.current.stop();
      stopBackgroundLocationTracking();
    };
  }, [appState, navigationMode, collectorId, updateSupabaseLocation]);

  // --- Helpers ---

  const smoothHeading = (nextHeading: number | null | undefined) => {
    const normalized = typeof nextHeading === 'number' && nextHeading >= 0 ? nextHeading : smoothedHeadingRef.current;
    let delta = normalized - smoothedHeadingRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    smoothedHeadingRef.current = (smoothedHeadingRef.current + delta * 0.25 + 360) % 360;
    setHeading(smoothedHeadingRef.current);
    return smoothedHeadingRef.current;
  };

  const setStableRouteOrigin = (coordinate: Coordinate) => {
    routeOriginRef.current = coordinate;
    lastRouteRefreshRef.current = Date.now();
    setRouteOrigin(coordinate);
  };

  const maybeUpdateDriverMarker = (coordinate: Coordinate, now: number) => {
    if (now - lastDriverMarkerUpdateRef.current < DRIVER_MARKER_UPDATE_INTERVAL_MS) return;
    lastDriverMarkerUpdateRef.current = now;
    if (collectorMarkerRef.current?.animateMarkerToCoordinate) {
      collectorMarkerRef.current.animateMarkerToCoordinate(coordinate, DRIVER_MARKER_UPDATE_INTERVAL_MS);
    }
    setDriverLocation(coordinate);
    setRegion((prev: typeof region) => ({ ...prev, ...coordinate }));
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

  // getDistance is now imported from ../../lib/algorithms

  /**
   * Checks if the collector is close enough to the contributor's location
   * to trigger the "Arrived" features (threshold: 150 meters).
   * This is a fallback and auto-trigger for apartments/gated communities.
   */
  function checkArrivedThreshold(lat: number, lng: number) {
    // Only auto-arrive while actively DRIVING (not while in 'navigating' overview mode)
    // This prevents premature job completion before the collector even starts moving
    if (appState === 'driving' && activeJob) {
      const dist = getHaversineDistance(lat, lng, activeJob.latitude, activeJob.longitude);
      if (dist < 150) {
        console.log(`Auto-arrived! Distance to contributor: ${Math.round(dist)}m (< 150m)`);
        handleArrived();
      }
    }
  }

  // --- Tracking Logic ---

  /**
   * Starts high-accuracy location tracking.
   * - Used during Navigation/Driving modes.
   * - Updates the map camera to follow the user.
   * - Syncs location to Supabase for the Contributor to see.
   * - Checks progress against the active route steps.
   */
  const startLocationTracking = async () => {
    if (locationSubscription) locationSubscription.remove();
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 5 },
      (newLocation) => {
        const { latitude, longitude, heading } = newLocation.coords;
        const coordinate = { latitude, longitude };
        const now = Date.now();

        latestDriverLocationRef.current = coordinate;
        maybeUpdateDriverMarker(coordinate, now);
        maybeRefreshRouteOrigin(coordinate, now);

        if (followCamera.current && mapRef.current && now - lastCameraUpdateRef.current >= CAMERA_UPDATE_INTERVAL_MS) {
          lastCameraUpdateRef.current = now;
          mapRef.current.animateCamera({
            center: coordinate,
            heading: smoothHeading(heading),
            pitch: DRIVING_VIEW_CONFIG.pitch,
            zoom: DRIVING_VIEW_CONFIG.zoom,
            altitude: DRIVING_VIEW_CONFIG.altitude
          }, { duration: CAMERA_UPDATE_INTERVAL_MS });
        }

        maybeSyncCollectorLocation(coordinate, now);
        checkProgress(latitude, longitude);
        checkArrivedThreshold(latitude, longitude);
      }
    );
    setLocationSubscription(sub);
  };

  const stopLocationTracking = () => {
    if (locationSubscription) {
      locationSubscription.remove();
      setLocationSubscription(null);
    }
  };

  /**
   * Starts lighter location tracking for external navigation mode.
   * Only syncs location to Supabase so contributors can see the collector.
   * Uses lower frequency (10m intervals) to conserve battery.
   */
  const startExternalModeLocationSync = async () => {
    if (locationSubscription) locationSubscription.remove();
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 10 },
      (newLocation) => {
        smoothHeading(newLocation.coords.heading);
        const { latitude, longitude } = newLocation.coords;
        const coordinate = { latitude, longitude };
        const now = Date.now();
        latestDriverLocationRef.current = coordinate;
        maybeUpdateDriverMarker(coordinate, now);
        maybeSyncCollectorLocation(coordinate, now);
        checkArrivedThreshold(latitude, longitude);
      }
    );
    setLocationSubscription(sub);
  };

  trackingActionsRef.current = {
    startInternal: startLocationTracking,
    startExternal: startExternalModeLocationSync,
    stop: stopLocationTracking,
  };

  /**
   * Checks if the user has reached the next step in the route.
   * 
   * Algorithm:
   * 1. Get current target step end location.
   * 2. Calculate distance between user and that point.
   * 3. If < 40 meters, advance to next step.
   * 4. Update UI with new instructions.
   * 
   * @param lat Current latitude
   * @param lng Current longitude
   */
  const checkProgress = (lat: number, lng: number) => {
    const steps = routeStepsRef.current;
    const index = currentStepIndexRef.current;

    // Safety check: No route or finished
    if (steps.length === 0 || index >= steps.length) return;

    const currentStep = steps[index];
    const distToTurn = getHaversineDistance(lat, lng, currentStep.end_location.lat, currentStep.end_location.lng);

    // Threshold: 40 meters to consider "arrived" at a waypoint/turn
    if (distToTurn < 40) {
      const nextIndex = index + 1;
      if (nextIndex < steps.length) {
        currentStepIndexRef.current = nextIndex;
        lastTurnDistanceRef.current = null;
        lastTurnDistanceUpdateRef.current = 0;
        const nextStep = steps[nextIndex];
        setNextTurn({
          instruction: stripHtml(nextStep.html_instructions),
          subInstruction: nextStep.distance.text,
          distance: nextStep.distance.text,
          icon: getIconForManeuver(nextStep.maneuver)
        });
      } else {
        // End of route
        setNextTurn((prev: typeof nextTurn) => ({ ...prev, instruction: "Arriving at destination", icon: "flag" }));
        handleArrived();
      }
    } else {
      const now = Date.now();
      const lastDistance = lastTurnDistanceRef.current;
      const hasMeaningfulDistanceChange = lastDistance === null || Math.abs(lastDistance - distToTurn) >= TURN_DISTANCE_DELTA_M;
      const canUpdateDistance = now - lastTurnDistanceUpdateRef.current >= TURN_DISTANCE_UPDATE_INTERVAL_MS;

      if (hasMeaningfulDistanceChange && canUpdateDistance) {
        lastTurnDistanceRef.current = distToTurn;
        lastTurnDistanceUpdateRef.current = now;
        setNextTurn((prev: typeof nextTurn) => ({ ...prev, distance: `${Math.round(distToTurn)} m` }));
      }
    }
  };

  // --- Handlers ---

  /**
   * Scans for nearby pending jobs using Supabase Geospatial queries (mocked via distance check).
   * 
   * Process:
   * 1. Check current GPS location.
   * 2. Query `contributors` table for users within 50km.
   * 3. Sort by distance.
   * 4. Select closest job as `activeJob`.
   * 5. Transition state to 'request_received'.
   * 
   * Edge Cases:
   * - No GPS permission: Logs error.
   * - No jobs found: Alerts user.
   */
  const handleSearchNow = async () => {
    if (!ready || appState !== 'idle' || routeCalculationInFlightRef.current) return;
    routeCalculationInFlightRef.current = true;
    setAppState('searching');
    const offerRetry = (title: string, message: string) => Alert.alert(title, message, [
      { text: 'Close' }, { text: 'Retry', onPress: () => void handleSearchNow() },
    ]);

    // 1. Get Current Location first
    let freshRegion = region;
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Location permission needed', 'Allow location access to find pickups.', [
          { text: 'Cancel' }, { text: 'Settings', onPress: () => void Linking.openSettings() },
        ]);
        setAppState('idle');
        routeCalculationInFlightRef.current = false;
        return;
      }

      const location = await withPickupTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
      freshRegion = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05
      };
      setPermission(true);
      smoothHeading(location.coords.heading);
      const freshCoordinate = { latitude: freshRegion.latitude, longitude: freshRegion.longitude };
      latestDriverLocationRef.current = freshCoordinate;
      setDriverLocation(freshCoordinate);
      setStableRouteOrigin(freshCoordinate);
      setRegion(freshRegion);
      if (mapRef.current) mapRef.current.animateToRegion(freshRegion, 1000);

      // Final sync before searching to ensure database is up to date
      await withPickupTimeout(updateSupabaseLocation(freshRegion.latitude, freshRegion.longitude));
      console.log("Pre-search location synced to Supabase");
    } catch (e) {
      console.log("Location Error:", e);
      routeCalculationInFlightRef.current = false;
      offerRetry('Location unavailable', 'Check GPS and your connection, then try again.');
      setAppState('idle');
      return;
    }

    try {
      const processedJobs = await withPickupTimeout(findNearbyCollectorJobs({
        collectorId,
        origin: freshRegion,
      }));

      if (processedJobs.length === 0) {
        offerRetry("No jobs nearby", "There are no active contributors within 10 km.");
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
      offerRetry('Could not load pickups', 'Check your connection and try again.');
      setAppState('idle');
    } finally {
      routeCalculationInFlightRef.current = false;
    }
  };

  // Tapping a marker selects it in the request popup; item details open from the popup.
  const handleMarkerPress = (job: Job) => {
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
        'Google API cost protection',
        `This build allows at most ${routeStopLimit} route stops. Increase EXPO_PUBLIC_GOOGLE_ROUTE_STOP_LIMIT only with matching API quotas.`
      );
    }
    if (added.length === 0) return [];

    const nextQueue = [...activeQueue, ...added];
    setActiveQueue(nextQueue);
    showToast(added.length === 1
      ? `Added to route · ${nextQueue.length} stop${nextQueue.length > 1 ? 's' : ''}`
      : `Added ${added.length} to route · ${nextQueue.length} stops`);
    return added;
  };

  const removeJobFromQueue = (job: Job) => {
    setActiveQueue((prev: Job[]) => prev.filter((j: Job) => j.id !== job.id));
    if (activeJob?.id === job.id) {
      setActiveJob(null);
      setRouteInfo(null);
    }
    showToast('Removed from route');
  };

  const handleAddToQueue = () => {
    if (activeJob) addJobsToQueue([activeJob]);
  };

  const handleToggleQueueFromList = (job: Job) => {
    if (activeQueue.some((j: Job) => j.id === job.id)) removeJobFromQueue(job);
    else addJobsToQueue([job]);
  };

  const handleAddAllFromList = () => {
    const added = addJobsToQueue(listedJobs);
    setNearbyChoices([]);
    setShowContributorListModal(false);
    const queue = [...activeQueue, ...added];
    if (!activeJob && queue.length > 0) setActiveJob(queue[0]);
  };

  /** Deselect the current contributor but keep the search results and route queue. */
  const handleCloseRequest = () => {
    setActiveJob(null);
    setRouteInfo(null);
  };

  /** Leave the search: clears results and the route queue. */
  const handleEndSearch = () => {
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
      Alert.alert('Google API cost protection', `This route exceeds the ${getRouteStopLimit()}-stop session safety limit.`);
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
        Alert.alert('Pickup unavailable', 'This pickup is no longer available. Review the remaining stops.');
        return;
      }

      setRouteTotal(previous => Math.max(previous, completedStops + queue.length));
      if (!continuing) {
        setMetricsScope(overview ? 'plan' : 'leg');
        setLegs([]);
      } else if (metricsScope === 'leg') {
        metrics = null;
      }
      setRouteMetrics(metrics);
      setRouteInfo(null);
      routeStepsRef.current = [];
      currentStepIndexRef.current = 0;
      lastTurnDistanceRef.current = null;
      lastTurnDistanceUpdateRef.current = 0;
      setStableRouteOrigin(latestDriverLocationRef.current);
      setNextTurn({
        instruction: 'Ready to start',
        subInstruction: 'Head towards pickup',
        distance: '0 m',
        icon: 'navigation',
      });
      setActiveJob(job);
      setShowFullQueueRoute(overview);
      setAvailableJobs([]);
      setAppState('navigating');
      if (continuing) Alert.alert('Job complete', 'Routing to next pickup: ' + job.address);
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
        handleBillableRouteError(error);
      } else {
        Alert.alert('Optimization error', 'Could not calculate the route. Please try again.');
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
    setNearbyChoices([]);
    setShowContributorListModal(false);
    setActiveJob(job);
  };

  const openMapsNavigation = () => {
    if (!activeJob) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${activeJob.latitude},${activeJob.longitude}&travelmode=driving`;
    Linking.openURL(url).catch(err => Alert.alert("Error", "Could not open map app."));
  };

  const fetchRealRouteSteps = async (originCoordinate: Coordinate = latestDriverLocationRef.current) => {
    if (!activeJob) return;
    try {
      const json = await fetchGoogleDirections({
        origin: originCoordinate,
        destination: { latitude: activeJob.latitude, longitude: activeJob.longitude },
        mode: 'driving',
      }, GOOGLE_MAPS_API_KEY);
      if (json.routes.length > 0 && json.routes[0].legs.length > 0) {
        const steps = json.routes[0].legs[0].steps;
        routeStepsRef.current = steps;
        currentStepIndexRef.current = 0;
        lastTurnDistanceRef.current = null;
        lastTurnDistanceUpdateRef.current = 0;
        if (steps.length > 0) {
          const firstStep = steps[0];
          setNextTurn({ instruction: stripHtml(firstStep.html_instructions), subInstruction: "Continue straight", distance: firstStep.distance.text, icon: getIconForManeuver(firstStep.maneuver) });
        }
      }
    } catch (error) {
      handleBillableRouteError(error);
      setNextTurn((prev: typeof nextTurn) => ({ ...prev, instruction: "Follow map route" }));
    }
  };

  const handleStartRide = () => {
    Alert.alert(t('collector.startNav'), t('collector.chooseNav'), [
      { text: "Open Google Maps", onPress: () => { setNavigationMode('external'); setAppState('driving'); openMapsNavigation(); if (mapRef.current) mapRef.current.animateCamera({ center: latestDriverLocationRef.current, pitch: 0, zoom: 16 }); } },
      { text: "Use In-App Map", onPress: () => { const currentLocation = latestDriverLocationRef.current; setShowFullQueueRoute(false); setStableRouteOrigin(currentLocation); followCamera.current = true; setNavigationMode('internal'); setAppState('driving'); fetchRealRouteSteps(currentLocation); if (mapRef.current) mapRef.current.animateCamera({ center: currentLocation, heading: smoothedHeadingRef.current, pitch: DRIVING_VIEW_CONFIG.pitch, zoom: DRIVING_VIEW_CONFIG.zoom, altitude: DRIVING_VIEW_CONFIG.altitude }, { duration: 1000 }); }, style: "default" },
      { text: t('common.cancel'), style: "cancel" }
    ]);
  };

  function handleArrived() {
    if (!activeJob || hasPendingWeightConfirmation) return;
    setAppState('arrived');
    stopLocationTracking();
  }

  handleArrivedRef.current = handleArrived;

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
    setHistory(previous => [...previous.slice(0, completedStops), pickupAddress(activeJob)]);
    setCompletedStops(count => count + 1);
    setActiveQueue(remaining);
    setActiveJob(null);
    setRouteInfo(null);
    stopLocationTracking();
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
  currentRoute.current = routeIdentity;
  const editQueue = async (mode: AlgorithmMode, skip?: Job) => {
    if (routeCalculationInFlightRef.current || !activeJob || activeQueue[0]?.id !== activeJob.id
      || !onTrip || hasPendingWeightConfirmation || currentRoute.current !== routeIdentity) return;
    const upcoming = activeQueue.slice(1);
    if (skip && !upcoming.some(job => job.id === skip.id)) return;
    if (!skip && (!shouldUseDistanceMatrix(upcoming.length) || activeQueue.length > getRouteStopLimit())) {
      Alert.alert('Route unchanged', 'Re-optimization requires at least two upcoming stops within the route limit.');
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
        Alert.alert('Pickup changed', 'Checking your assigned pickups again.');
        retryRestore();
        return;
      }
      if (ownership === 'assigned' || (!skip && ownership !== 'valid')) {
        Alert.alert('Route unchanged', ownership === 'assigned'
          ? 'An assigned pickup cannot be skipped or reordered.'
          : 'A pickup is no longer available. Check the remaining stops before re-optimizing.');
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
        showToast('Upcoming stops reordered');
        setOverviewOpen(false);
      }
    } catch (error) {
      if (shouldNotifyBillableApiError(error)) handleBillableRouteError(error);
      else Alert.alert('Route unchanged', 'Could not verify or update your route. Please retry.');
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
    setRouteInfo({ distance: next[0].distance, duration: next[0].duration });
    setLegs(previous => {
      const start = previous.findIndex(leg => leg.id === activeJob.id);
      return next.length === 1 && start >= 0 ? [...next, ...previous.slice(start + 1)] : next;
    });
  };

  const focusRoute = (job?: Job) => {
    followCamera.current = false;
    setOverviewOpen(false);
    if (job) {
      mapRef.current?.animateCamera({ center: { latitude: job.latitude, longitude: job.longitude }, heading: 0, pitch: 0, zoom: 17 });
    } else {
      mapRef.current?.fitToCoordinates([latestDriverLocationRef.current, ...activeQueue.map(({ latitude, longitude }) => ({ latitude, longitude }))],
        { animated: true, edgePadding: { top: 100, right: 80, bottom: appState === 'driving' ? 180 : 50, left: 50 } });
    }
  };

  const handleMapTypeToggle = () => setMapType((prev: MapType) => (prev === 'standard' ? 'satellite' : prev === 'satellite' ? 'hybrid' : 'standard'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <CollectorMapLayer
        mapRef={mapRef}
        collectorMarkerRef={collectorMarkerRef}
        colors={colors}
        height={height}
        arrivalHeight={arrivalHeight}
        mapType={mapType}
        region={region}
        permission={permission}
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
        onRouteError={handleBillableRouteError}
      />

      {overviewOpen && onTrip && !hasPendingWeightConfirmation && (
        <RouteOverview
          queue={activeQueue} completed={completedStops} total={progress.total} history={history}
          trip={remainingTrip(activeQueue.map(job => job.id), legs)}
          busy={editingRoute}
          onClose={() => setOverviewOpen(false)}
          onFocus={focusRoute}
          onSkip={job => Alert.alert('Skip pickup?', pickupAddress(job), [
            { text: 'Cancel' }, { text: 'Skip', onPress: () => void editQueue(algorithmMode, job) },
          ])}
          onOptimize={() => void editQueue(algorithmMode)}
        />
      )}
      <ChatModal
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
        onAddAll={handleAddAllFromList}
      />

      {/* Top Right Utility Buttons */}
      <View style={[styles.topRightButtons, { top: (appState === 'driving' && navigationMode === 'internal' ? 252 : 60) + insets.top }]}>
        {appState !== 'driving' && (
          <>
            <TouchableOpacity style={styles.floatingCircleBtn} onPress={handleMapTypeToggle}>
              <Ionicons name="layers" size={24} color="#333" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.floatingCircleBtn} onPress={() => {
              if (mapRef.current) {
                mapRef.current.animateToRegion(region, 500);
              }
            }}>
              <Ionicons name="navigate" size={24} color="#333" />
            </TouchableOpacity>
          </>
        )}

        {(appState === 'driving' || appState === 'arrived') && !hasPendingWeightConfirmation && (
          <TouchableOpacity accessibilityLabel="Route overview" style={styles.floatingCircleBtn} onPress={() => setOverviewOpen(true)}>
            <Ionicons name="list" size={26} color="#333" />
          </TouchableOpacity>
        )}
        {/* EcoBot / AI Trigger Button */}
        <View style={{ alignItems: 'flex-end' }}>
          {showSafetyTooltip && (
            <TouchableOpacity
              activeOpacity={0.9}
              style={[styles.safetyTooltip, { backgroundColor: isDark ? colors.card : '#FFF' }]}
              onPress={() => {
                setShowSafetyTooltip(false);
                setIsEcoBotOpen(true);
              }}
            >
              <Text style={[styles.safetyTooltipText, { color: colors.text }]}>{tooltipText}</Text>
              <View style={[styles.tooltipArrow, { borderTopColor: isDark ? colors.card : '#FFF' }]} />
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.floatingCircleBtn}
            onPress={() => {
              setShowSafetyTooltip(false);
              setInitialEcoBotMsg(undefined);
              setIsEcoBotOpen(true);
            }}
          >
            <Text style={{ fontSize: 24 }}>🤖</Text>
          </TouchableOpacity>
        </View>
      </View>
      {(!ready || assignmentUncertain) && (
        <View style={styles.idleOverlay} pointerEvents="box-none">
          <TouchableOpacity
            disabled={!failed && !assignmentUncertain}
            style={[styles.searchButtonGradient, { backgroundColor: colors.primary }]}
            onPress={() => {
              setAssignmentUncertain(false);
              retryRestore();
            }}
          >
            <Text style={styles.searchButtonText}>
              {assignmentUncertain ? 'Retry checking assignment' : failed ? 'Retry restoring pickups' : 'Checking pickups…'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      {ready && !assignmentUncertain && appState === 'idle' && (
        <View style={styles.idleOverlay} pointerEvents="box-none">
          <TouchableOpacity onPress={handleSearchNow} activeOpacity={0.8}>
            <LinearGradient
              colors={isDark ? ['#00ff88', '#008f44'] : ['#10b981', '#064e3b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.searchButtonGradient}
            >
              <Ionicons name="search" size={20} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.searchButtonText}>{t('collector.searchNow') || 'Find Jobs'}</Text>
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
          bottom={120 + insets.bottom}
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
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: 120 + insets.bottom,
            flexDirection: 'row',
            gap: 10,
            padding: 10,
            borderRadius: 20,
            backgroundColor: isDark ? 'rgba(30, 32, 30, 0.98)' : 'rgba(255, 255, 255, 0.98)',
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <TouchableOpacity
            onPress={() => setShowContributorListModal(true)}
            style={{ flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', borderWidth: 1, borderColor: colors.primary }}
          >
            <Text style={{ color: colors.primary, fontWeight: '800' }}>List ({availableJobs.length})</Text>
          </TouchableOpacity>
          {activeQueue.length > 0 && (
            <TouchableOpacity
              onPress={handleStartRoute}
              style={{ flex: 1.4, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: colors.primary }}
            >
              <Text style={{ color: '#fff', fontWeight: '800' }}>Navigate All ({activeQueue.length})</Text>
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
            top: insets.top + 12,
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
          onArrived={handleArrived}
          onOpenMaps={openMapsNavigation}
        />
      )}
      {appState === 'driving' && navigationMode === 'internal' && (
        <InternalDrivingOverlay
          topInset={insets.top}
          bottomInset={insets.bottom}
          colors={colors}
          isDark={isDark}
          nextTurn={nextTurn}
          nextStepInstruction={routeStepsRef.current.length > currentStepIndexRef.current + 1
            ? stripHtml(routeStepsRef.current[currentStepIndexRef.current + 1].html_instructions || 'Arrive')
            : undefined}
          routeInfo={routeInfo}
          onRecenter={() => {
            followCamera.current = true;
            mapRef.current?.animateCamera({
              center: latestDriverLocationRef.current,
              heading: smoothedHeadingRef.current,
              pitch: DRIVING_VIEW_CONFIG.pitch,
              zoom: DRIVING_VIEW_CONFIG.zoom,
              altitude: DRIVING_VIEW_CONFIG.altitude,
            }, { duration: 500 });
          }}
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
          if (mapRef.current) mapRef.current.animateToRegion(region, 500);
        }}
        onOptimizeRoute={(mode) => {
          setIsEcoBotOpen(false);
          if (onTrip) void editQueue(mode);
          else selectAlgorithmMode(mode);
        }}
        onMarkArrived={() => {
          setIsEcoBotOpen(false);
          if (appState === 'driving' || appState === 'navigating') {
            handleArrived();
          }
        }}
      />
    </SafeAreaView>
  );
}
