import { FontAwesome, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, AppStateStatus, Dimensions, Image, Linking, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MapView from 'react-native-maps';
import {
  useSharedValue,
  withRepeat,
  withTiming
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import CollectorMapLayer from '../../components/collector/CollectorMapLayer';
import CollectorRequestPopup from '../../components/collector/CollectorRequestPopup';
import ContributorListModal from '../../components/collector/ContributorListModal';
import InnovationVisualizerModal from '../../components/collector/InnovationVisualizerModal';
import WeightVerificationModal from '../../components/collector/WeightVerificationModal';
import ChatModal from '../../components/contributor/ChatModal';
import EcoBot from '../../components/EcoBot';
import JobDetailModal from '../../components/JobDetailModal';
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
import { supabase } from '../../lib/supabase';
import { CollectorAppState, Job, MapType, Transaction } from '../../types';
import type { Coordinate, NavigationMode, NextTurn } from '../../types/collector';


// --- Configuration ---
/** Google Maps API Key from environment variables. Essential for MapView and Directions API. */
const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY!;
const { width, height } = Dimensions.get('window');
const CAMERA_UPDATE_INTERVAL_MS = 900;
const DRIVER_MARKER_UPDATE_INTERVAL_MS = 800;
const SUPABASE_SYNC_INTERVAL_MS = 4000;
const ROUTE_REFRESH_INTERVAL_MS = 300000; // 5 minutes (reduced from 30 seconds to prevent high billing)
const ROUTE_REFRESH_DISTANCE_M = 80;
const TURN_DISTANCE_UPDATE_INTERVAL_MS = 900;
const TURN_DISTANCE_DELTA_M = 15;

// --- Navigation Config ---
/** Configuration for the map camera when in driving mode (pitch, zoom, altitude). */
const DRIVING_VIEW_CONFIG = GameMechanics.MAP.DRIVING_VIEW;

// --- Styles ---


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
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const collectorMarkerRef = useRef<any>(null);
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { collectorId } = useCollectorIdentity(user);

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
  const [showDetailModal, setShowDetailModal] = useState(false);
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
  const routeStepsRef = useRef<any[]>([]);
  /** Index of the current step in `routeStepsRef`. */
  const currentStepIndexRef = useRef(0);
  const latestDriverLocationRef = useRef<Coordinate>({ latitude: 3.1390, longitude: 101.6869 });
  const routeOriginRef = useRef<Coordinate>({ latitude: 3.1390, longitude: 101.6869 });
  const lastCameraUpdateRef = useRef(0);
  const lastDriverMarkerUpdateRef = useRef(0);
  const lastSupabaseSyncRef = useRef(0);
  const lastRouteRefreshRef = useRef(0);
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
    setRouteMetrics(prev => {
      if (!prev) return newMetrics;
      if (newMetrics.mode === 'green') {
        // Green mode: update route metrics from per-leg green routing analysis
        return {
          ...prev,
          distance: newMetrics.distance,
          duration: newMetrics.duration,
          elevationGain: newMetrics.elevationGain,
          energyScore: newMetrics.energyScore,
          standardEnergy: newMetrics.standardEnergy,
        };
      }
      // Standard mode: only update path-sampled elevation for display consistency
      return {
        ...prev,
        elevationGain: newMetrics.elevationGain,
      };
    });
  }, []);
  const [showInnovationModal, setShowInnovationModal] = useState(false);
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
    reoptimizeRoute,
  } = useCollectorNavigation({
    activeQueue,
    getCurrentLocation: () => latestDriverLocationRef.current,
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    setActiveQueue,
    setRouteMetrics,
    setActiveJob,
  });
  const { isChatOpen, setIsChatOpen, messages, handleSendMessage } = useCollectorChat(activeJob, collectorId);
  const { balance, totalWeight } = useCollectorStats(collectorId);
  const {
    isWeightModalOpen,
    setIsWeightModalOpen,
    actualWeight,
    setActualWeight,
    waitingForConfirmation,
    setWaitingForConfirmation,
    setCurrentTransactionId,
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

  useCollectorBackHandler({
    appState,
    activeQueueLength: activeQueue.length,
    t,
    setAppState,
    setAvailableJobs,
    setActiveJob,
  });

  useCollectorSafetyAdvisor({
    activeJob,
    appState,
    setInitialEcoBotMsg,
    setTooltipText,
    setShowSafetyTooltip,
  });
  const { updateSupabaseLocation } = useCollectorLocation({ collectorId, appState });
  const { resolveAddressForJob } = useCollectorJobs({
    collectorId,
    setActiveJob,
    setAvailableJobs,
    setAppState,
  });

  // --- Animation Refs ---
  const pulseValue = useSharedValue(0);

  useEffect(() => {
    pulseValue.value = withRepeat(
      withTiming(1, { duration: 2000 }),
      -1,
      false
    );
  }, []);

  // --- AppState tracking ---
  /** Tracks if app is returning from background to defer heavy operations */
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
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
                handleArrived();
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
  }, [appState, navigationMode, collectorId]);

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

        if (mapRef.current) {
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
  }, []);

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
        startLocationTracking();
      } else if (appState === 'driving' && navigationMode === 'external') {
        // BACKGROUND tracking for Google Maps navigation
        stopLocationTracking();
        startBackgroundLocationTracking().then(success => {
          if (success) {
            console.log('Background location tracking enabled');
          } else {
            // Fallback to foreground tracking
            console.log('Background tracking failed, using foreground fallback');
            startExternalModeLocationSync();
          }
        });
      } else {
        // navigating or arrived: foreground tracking
        // Also do an immediate one-shot location sync so contributor can see collector
        // position right after acceptance (before the watcher fires its first update)
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
          .then(loc => updateSupabaseLocation(loc.coords.latitude, loc.coords.longitude))
          .catch(e => console.log('Immediate navigating sync failed:', e));
        startExternalModeLocationSync();
      }
    } else {
      stopLocationTracking();
      stopBackgroundLocationTracking();
    }

    return () => {
      stopLocationTracking();
      stopBackgroundLocationTracking();
    };
  }, [appState, navigationMode, collectorId]);

  // --- Helpers ---

  const smoothHeading = (nextHeading: number | null | undefined) => {
    const normalized = typeof nextHeading === 'number' && nextHeading >= 0 ? nextHeading : smoothedHeadingRef.current;
    let delta = normalized - smoothedHeadingRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    smoothedHeadingRef.current = (smoothedHeadingRef.current + delta * 0.25 + 360) % 360;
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
    const distanceFromRouteOrigin = getHaversineDistance(
      coordinate.latitude,
      coordinate.longitude,
      routeOriginRef.current.latitude,
      routeOriginRef.current.longitude
    );

    // Only refresh the route if:
    // 1. The user has moved a significant distance (>= 80 meters) from the last route origin.
    // 2. OR, 5 minutes have passed AND the user has moved at least slightly (> 10 meters) to prevent refreshing when completely stationary at a desk.
    if (
      distanceFromRouteOrigin >= ROUTE_REFRESH_DISTANCE_M ||
      (now - lastRouteRefreshRef.current >= ROUTE_REFRESH_INTERVAL_MS && distanceFromRouteOrigin > 10)
    ) {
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

        if (mapRef.current && now - lastCameraUpdateRef.current >= CAMERA_UPDATE_INTERVAL_MS) {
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
    setAppState('searching');

    // 1. Get Current Location first
    let freshRegion = region;
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert("Permission Denied", "Location permission is required to find jobs.");
        setAppState('idle');
        return;
      }

      const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      freshRegion = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05
      };
      const freshCoordinate = { latitude: freshRegion.latitude, longitude: freshRegion.longitude };
      latestDriverLocationRef.current = freshCoordinate;
      setDriverLocation(freshCoordinate);
      setStableRouteOrigin(freshCoordinate);
      setRegion(freshRegion);
      if (mapRef.current) mapRef.current.animateToRegion(freshRegion, 1000);

      // Final sync before searching to ensure database is up to date
      await updateSupabaseLocation(freshRegion.latitude, freshRegion.longitude);
      console.log("Pre-search location synced to Supabase");
    } catch (e) {
      console.log("Location Error:", e);
      Alert.alert("Location Error", "Could not determine your location.");
      setAppState('idle');
      return;
    }

    try {
      // 2. Fetch Active Contributors OR ones already assigned to this collector
      // Simplified query to avoid nested AND inside OR for better compatibility
      const { data: rawContributors, error } = await supabase
        .from('contributors')
        .select('*')
        .or(`status.eq.active,collector_id.eq.${collectorId}`)
        .limit(50);

      // Filter locally to ensure we only get 'active' OR 'assigned to ME'
      const contributors = (rawContributors || []).filter((c: any) =>
        c.status === 'active' || (c.status === 'assigned' && c.collector_id === collectorId)
      );

      if (error) throw error;

      if (!contributors || contributors.length === 0) {
        Alert.alert("No contributors found", "There are no active contributors online right now.");
        setAppState('idle');
        return;
      }

      const processedJobs: Job[] = [];
      const MAX_DISTANCE_METERS = 10000; // 10km radius

      for (const c of contributors) {
        // Skip self if testing on same device/account (optional but good practice)
        if (c.id === collectorId) continue;

        const dist = getHaversineDistance(freshRegion.latitude, freshRegion.longitude, c.latitude, c.longitude);
        if (dist > MAX_DISTANCE_METERS) continue;

        // Fetch profile
        let phone = '';
        let contributorName = 'Contributor';
        let contributorAvatar = '';

        // Optimisation: Could allow null profile if just showing map pins, but we want details
        const { data: profile } = await supabase.from('profiles').select('contact_number, full_name, avatar_url').eq('id', c.id).single();
        if (profile) {
          phone = profile.contact_number;
          contributorName = profile.full_name || 'Contributor';
          contributorAvatar = profile.avatar_url;
        }

        // Fetch real waste types from scanned_items
        let wasteType: string[] = [];
        const { data: scannedItems } = await supabase
          .from('scanned_items')
          .select('material')
          .eq('contributor_id', c.id)
          .is('transaction_id', null) // only pending (unlinked) items
          .limit(10);
        if (scannedItems && scannedItems.length > 0) {
          // Deduplicate materials, show up to 3
          const uniqueMaterials = [...new Set(scannedItems.map((i: any) => i.material).filter(Boolean))];
          wasteType = uniqueMaterials.slice(0, 3) as string[];
        }

        processedJobs.push({
          id: c.id,
          latitude: c.latitude,
          longitude: c.longitude,
          address: "Tap to view address",
          wasteType,
          status: 'pending',
          distanceLabel: dist > 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
          rawDistance: dist,
          phoneNumber: phone,
          contributorName: contributorName,
          contributorAvatar: contributorAvatar
        });
      }

      // 3. Check if any jobs remain after filtering
      if (processedJobs.length === 0) {
        Alert.alert("No jobs nearby", "Access contributors found, but they are too far away (>50km).");
        setAppState('idle');
        return;
      }

      // 4. Sort and Set
      processedJobs.sort((a, b) => a.rawDistance - b.rawDistance);
      setAvailableJobs(processedJobs);

      // Resolve addresses for all jobs in parallel
      processedJobs.forEach(job => resolveAddressForJob(job));
      setRouteInfo(null);

      // Show contributor selection modal
      setTimeout(() => {
        setAppState('request_received');
        setShowContributorListModal(true);
      }, 1500);

    } catch (err: any) {
      console.error("Search Error:", err);
      Alert.alert("Error", err.message || "Failed to search for jobs.");
      setAppState('idle');
    }
  };

  const handleMarkerPress = (job: Job) => {
    setActiveJob(job);
    setRouteInfo(null);
    if (job.address === "Tap to view address") resolveAddressForJob(job);
    setShowDetailModal(true);
  };

  const handleAddToQueue = () => {
    if (!activeJob) return;

    // Add to queue if not already there
    setActiveQueue((prev: Job[]) => {
      if (prev.find((j: Job) => j.id === activeJob.id)) return prev;
      return [...prev, activeJob];
    });

    // Reset view to searching/idle context but keep job selected or deselect?
    // Let's keep it selected so they see it's added.
    Alert.alert("Added to Route", "Job added to your pickup queue.");
    // Optionally: clear activeJob to allow selecting others?
    // setActiveJob(null);
  };

  const getRouteJobs = () => {
    if (!activeJob) return activeQueue;
    if (activeQueue.some((job: Job) => job.id === activeJob.id)) return activeQueue;
    return [...activeQueue, activeJob];
  };

  /**
   * Initiates the optimized route for multiple pickups.
   * 
   * Logic:
   * 1. Collects all jobs in `activeQueue`.
   * 2. Runs TSP (Traveling Salesperson) optimization algorithm (Standard or Green).
   * 3. Reorders queue based on optimal path.
   * 4. Auto-accepts the first job in the new sequence.
   */
  const handleStartRoute = () => {
    const routeJobs = getRouteJobs();

    if (routeJobs.length === 0) {
      return;
    }

    if (routeJobs.length === 1) {
      handleAcceptJob(routeJobs[0]);
      return;
    }

    // Optimize Route using Real Google Data (Matrix + Elevation)
    const currentLocation = latestDriverLocationRef.current;
    const startPoint: Point = { id: 'start', latitude: currentLocation.latitude, longitude: currentLocation.longitude };

    // Set a loading state before starting async optimization
    setAppState('searching');

    solveRealTSP(startPoint, routeJobs, GOOGLE_MAPS_API_KEY, algorithmMode)
      .then(result => {
        // Map Point results back to the original Job objects to preserve all fields (address, name, etc.)
        const optimizedJobs = result.path.slice(1).map((p: Point) =>
          routeJobs.find((j: Job) => j.id === p.id)
        ).filter(Boolean) as Job[];

        setActiveQueue(optimizedJobs);
        setRouteMetrics(result.metrics); // Store for research display
        handleAcceptJob(optimizedJobs[0], optimizedJobs.length > 1, optimizedJobs);

        console.log("Real Road Results:", result.metrics);
      })
      .catch(err => {
        console.error("TSP Error:", err);
        Alert.alert("Optimization Error", "Failed to calculate real-world route.");
        setAppState('request_received');
      });
  };

  const handleAcceptJob = async (job: Job, isMultiStop: boolean = false, queueOverride?: Job[]) => {
    if (!job || !collectorId) return;

    try {
      // 1. Update contributor status to 'assigned' to hide from other collectors
      console.log("Accepting job, updating status for contributor:", job.id);
      const { data, error } = await supabase
        .from('contributors')
        .update({ status: 'assigned', collector_id: collectorId })
        .eq('id', job.id)
        .select();
      if (error) {
        console.error("Failed to update status to assigned:", error);
        throw error;
      }

      console.log("Status updated to assigned. Rows affected:", data?.length);

      // 2. If it's a single accept (not via handleStartRoute), calculate metrics for research
      if (!isMultiStop && appState !== 'searching') {
        const currentLocation = latestDriverLocationRef.current;
        const startPoint: Point = { id: 'start', latitude: currentLocation.latitude, longitude: currentLocation.longitude };
        solveRealTSP(startPoint, [job], GOOGLE_MAPS_API_KEY, algorithmMode)
          .then(result => {
            setRouteMetrics(result.metrics);
            console.log("Single Job Real Metrics:", result.metrics);
          })
          .catch(err => console.error("Single Job Metric Error:", err));
      }

      // 3. Reset navigation state from previous job to prevent stale checkProgress
      //    triggering handleArrived immediately (collector is still near old destination)
      routeStepsRef.current = [];
      currentStepIndexRef.current = 0;
      lastTurnDistanceRef.current = null;
      lastTurnDistanceUpdateRef.current = 0;
      setStableRouteOrigin(latestDriverLocationRef.current);
      setNextTurn({
        instruction: "Ready to start",
        subInstruction: "Head towards pickup",
        distance: "0 m",
        icon: "navigation"
      });

      setActiveJob(job);
      setAppState('navigating');
      setAvailableJobs([]);

      if (mapRef.current) {
        const queueForFit = queueOverride || activeQueue;
        const coordinatesToFit = (isMultiStop && queueForFit.length > 0)
          ? [latestDriverLocationRef.current, ...queueForFit.map((j: Job) => ({ latitude: j.latitude, longitude: j.longitude }))]
          : [latestDriverLocationRef.current, { latitude: job.latitude, longitude: job.longitude }];

        mapRef.current.fitToCoordinates(
          coordinatesToFit,
          { edgePadding: { top: 100, right: 50, bottom: 250, left: 50 }, animated: true }
        );
      }
    } catch (err) {
      console.error("Error accepting job:", err);
      Alert.alert("Error", "Could not assign job to you.");
    }
  };

  const handleDeclineJob = () => {
    setActiveJob(null);
    setAvailableJobs([]);
    // Also remove from queue if it was there
    if (activeJob) {
      setActiveQueue((prev: Job[]) => prev.filter((j: Job) => j.id !== activeJob.id));
    }
    setAppState('idle');
  };

  /**
   * Handles selection of a contributor from the modal list.
   * Sets the selected job as active and zooms the map to show both
   * the collector and the selected contributor.
   */
  const handleSelectContributor = (job: Job) => {
    setShowContributorListModal(false);
    setActiveJob(job);
    if (mapRef.current) {
      mapRef.current.fitToCoordinates(
        [latestDriverLocationRef.current, { latitude: job.latitude, longitude: job.longitude }],
        { edgePadding: { top: 100, right: 50, bottom: 300, left: 50 }, animated: true }
      );
    }
  };

  const openMapsNavigation = () => {
    if (!activeJob) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${activeJob.latitude},${activeJob.longitude}&travelmode=driving`;
    Linking.openURL(url).catch(err => Alert.alert("Error", "Could not open map app."));
  };

  const fetchRealRouteSteps = async (originCoordinate: Coordinate = latestDriverLocationRef.current) => {
    if (!activeJob) return;
    try {
      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${originCoordinate.latitude},${originCoordinate.longitude}&destination=${activeJob.latitude},${activeJob.longitude}&key=${GOOGLE_MAPS_API_KEY}`;
      const response = await fetch(url);
      const json = await response.json();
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
    } catch (error) { console.log(error); setNextTurn((prev: typeof nextTurn) => ({ ...prev, instruction: "Follow map route" })); }
  };

  const handleStartRide = () => {
    Alert.alert(t('collector.startNav'), t('collector.chooseNav'), [
      { text: "Open Google Maps", onPress: () => { setNavigationMode('external'); setAppState('driving'); openMapsNavigation(); if (mapRef.current) mapRef.current.animateCamera({ center: latestDriverLocationRef.current, pitch: 0, zoom: 16 }); } },
      { text: "Use In-App Map", onPress: () => { const currentLocation = latestDriverLocationRef.current; setStableRouteOrigin(currentLocation); setNavigationMode('internal'); setAppState('driving'); fetchRealRouteSteps(currentLocation); if (mapRef.current) mapRef.current.animateCamera({ center: currentLocation, heading: smoothedHeadingRef.current, pitch: DRIVING_VIEW_CONFIG.pitch, zoom: DRIVING_VIEW_CONFIG.zoom, altitude: DRIVING_VIEW_CONFIG.altitude }, { duration: 1000 }); }, style: "default" },
      { text: t('common.cancel'), style: "cancel" }
    ]);
  };

  function handleArrived() {
    if (hasPendingWeightConfirmation) return;
    setAppState('arrived');
    stopLocationTracking();
    if (mapRef.current) mapRef.current.animateCamera({ pitch: 0, zoom: 18, center: { latitude: activeJob!.latitude, longitude: activeJob!.longitude } });
  }

  const handleCollected = () => {
    if (!activeJob) return;
    if (hasPendingWeightConfirmation) {
      setIsWeightModalOpen(true);
      return;
    }
    setActualWeight("");
    setIsWeightModalOpen(true);
  };

  /**
   * Submits the verified weight to the server.
   * Creates a 'pending' transaction that the Contributor must verify on their device.
   * 
   * Validation:
   * - Weight must be a valid number > 0.
   * 
   * Side Effects:
   * - Creates `transactions` record.
   * - Sets `waitingForConfirmation` to true, blocking UI.
   */
  const submitWeight = async () => {
    if (hasPendingWeightConfirmation) {
      Alert.alert("Request already submitted", "Waiting for the contributor to confirm the collection weight.");
      return;
    }

    const parsedWeight = parseFloat(actualWeight.trim());
    if (!actualWeight.trim() || isNaN(parsedWeight) || parsedWeight <= 0 || !activeJob || !collectorId) {
      Alert.alert("Invalid Input", "Please enter a valid weight in kg.");
      return;
    }

    setWaitingForConfirmation(true);
    try {
      const { data, error } = await supabase.from('transactions').insert({
        collector_id: collectorId,
        contributor_id: activeJob.id,
        weight_kg: parsedWeight,
        status: 'pending'
      }).select().single();

      if (error) throw error;
      if (data) setCurrentTransactionId(data.id);

    } catch (e: any) {
      Alert.alert("Error", e.message);
      setWaitingForConfirmation(false);
    }
  };
  /**
   * Completes the current job and advances to the next one.
   * 
   * Flow:
   * 1. Remove current job from queue.
   * 2. Check for next job.
   * 3. IF next job exists -> Auto-route to it.
   * 4. ELSE -> Show completion screen ('completed' state).
   */
  const handleFinishJob = async (transactionPayload?: Transaction) => {
    // 1. Update contributor status to 'completed'
    if (activeJob) {
      console.log("Finishing job, updating status for contributor:", activeJob.id);
      const { data, error } = await supabase
        .from('contributors')
        .update({ status: 'completed' })
        .eq('id', activeJob.id)
        .select();

      if (error) {
        console.error("Failed to update status to completed:", error);
      } else {
        console.log("Status updated to completed. Rows affected:", data?.length);
      }
      setActiveQueue((prev: Job[]) => prev.filter((j: Job) => j.id !== activeJob!.id));
    }

    if (transactionPayload) {
      setLastTransaction(transactionPayload);
    }

    // Check if more jobs exist
    const remainingQueue = activeQueue.filter((j: Job) => j.id !== activeJob?.id);

    if (remainingQueue.length > 0) {
      const nextJob = remainingQueue[0];

      // Stop any active tracking before transitioning to next job
      // This prevents checkProgress from firing with stale route data
      stopLocationTracking();

      Alert.alert("Job Complete", `Routing to next pickup: ${nextJob.address}...`);
      handleAcceptJob(nextJob, true, remainingQueue);
    } else {
      Alert.alert("All Done!", "Route completed.");
      // Clear route state immediately so the green line disappears from the map
      setActiveJob(null);
      setActiveQueue([]);
      setAvailableJobs([]);
      setRouteInfo(null);
      setRouteMetrics(null);
      stopLocationTracking();
      setAppState('completed'); // Shows the "RM 5" screen
    }
  };
  const handleMapTypeToggle = () => setMapType((prev: MapType) => (prev === 'standard' ? 'satellite' : prev === 'satellite' ? 'hybrid' : 'standard'));

  // --- Render Components ---

  // Weight modal now uses extracted component

  // Chat modal now uses extracted ChatModal component

  /**
   * Renders the popup when a job request is received (activeJob selected).
   * Shows address, distance, and 'Accept'/'Decline' buttons.
   * Also allows toggling the Algorithm Mode (Standard vs Green).
   */
  const renderNavigationPanel = () => (
    <View style={[styles.navPanel, { paddingBottom: insets.bottom + 10, backgroundColor: isDark ? 'rgba(30,30,30,0.95)' : '#FFF' }]}>
      <View style={styles.dragHandle} />
      <View style={styles.navHeader}>
        <Image source={{ uri: activeJob?.contributorAvatar || "https://i.pravatar.cc/150?u=default" }} style={styles.navAvatar} />
        <View style={{ flex: 1, marginHorizontal: 12, justifyContent: 'center' }}>
          <Text style={[styles.navName, { color: colors.text }]} numberOfLines={2} ellipsizeMode='tail'>{activeJob?.address || "Unknown Location"}</Text>
          <Text style={[styles.navSub, { color: colors.textSecondary }]}>STOP {activeQueue.indexOf(activeJob!) + 1} OF {activeQueue.length}</Text>
        </View>
        <View style={styles.statsContainer}>
          <Text style={[styles.navTime, { color: colors.primary }]}>
            {routeMetrics ? Math.ceil(routeMetrics.duration / 60) : (routeInfo ? Math.ceil(routeInfo.duration) : 0)} min
          </Text>
          <Text style={[styles.navDist, { color: colors.textSecondary }]}>
            {routeMetrics ? (routeMetrics.distance / 1000).toFixed(2) : (routeInfo ? (routeInfo.distance).toFixed(2) : "0.00")} km
          </Text>
        </View>
      </View>

      {algorithmMode === 'green' && (
        <View style={[styles.impactHighlight, { backgroundColor: colors.primary + '15', flexDirection: 'column', alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 12 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
            <MaterialCommunityIcons name="leaf" size={16} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={[styles.impactHighlightText, { color: colors.primary, fontWeight: '600' }]}>
              Green Mode: Optimizing for lower energy
            </Text>
          </View>
          <Text style={{ fontSize: 11, color: colors.textSecondary, marginLeft: 22, lineHeight: 15 }}>
            {t('home.ecoExplanation')}
          </Text>
        </View>
      )}

      {routeMetrics && (
        <View style={[styles.optimizationStats, { backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F8FAFC', borderColor: colors.border }]}>

          <TouchableOpacity
            onPress={() => setShowInnovationModal(true)}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}
          >
            <Text style={[styles.optTitle, { color: colors.text, marginBottom: 0 }]}>REAL-TIME ROUTE OPTIMIZATION</Text>
            <MaterialCommunityIcons name="information-outline" size={18} color={colors.primary} />
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
            <View style={styles.optItem}>
              <Text style={styles.optLabel}>TOTAL DISTANCE</Text>
              <Text style={[styles.optValue, { color: colors.text }]}>{(routeMetrics.distance / 1000).toFixed(2)} km</Text>
            </View>
            <View style={styles.optItem}>
              <Text style={styles.optLabel}>ELEVATION GAIN</Text>
              <Text style={[styles.optValue, { color: colors.text }]}>{routeMetrics.elevationGain.toFixed(0)} m</Text>
            </View>
            <View style={styles.optItem}>
              <Text style={styles.optLabel}>ENERGY SAVED</Text>
              <Text style={[styles.optValue, { color: colors.primary }]}>{(() => {
                if (algorithmMode === 'green' && routeMetrics.standardEnergy) {
                  // Calculate actual energy savings relative to Standard Mode
                  const savings = ((routeMetrics.standardEnergy - routeMetrics.energyScore) / routeMetrics.standardEnergy) * 100;
                  return Math.max(0, Math.round(savings)).toString();
                } else {
                  // Standard mode has 0% energy savings as it is the baseline
                  return "0";
                }
              })()}%</Text>
            </View>
          </View>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 12, marginTop: 5 }}>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={() => {
          if (activeJob?.phoneNumber) Linking.openURL(`tel:${activeJob.phoneNumber}`);
          else Alert.alert("No Phone", "Contributor hasn't provided a number");
        }}><Ionicons name="call" size={20} color={colors.text} /></TouchableOpacity>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={() => setIsChatOpen(true)}><Ionicons name="chatbubble" size={20} color={colors.text} /></TouchableOpacity>
        <TouchableOpacity style={[styles.startRideButton, { backgroundColor: colors.primary }]} onPress={handleStartRide}>
          <FontAwesome name="location-arrow" size={18} color="#fff" style={{ marginRight: 10 }} />
          <Text style={styles.buttonText}>START NAVIGATION</Text>
        </TouchableOpacity>
      </View>
    </View >
  );

  // ... (Keeping internal/external navigation overlays exactly as they were)
  /**
   * Renders the custom Turn-by-Turn navigation overlay.
   * - Top banner: Next maneuver instruction.
   * - Bottom bar: Stats (time/dist) and 'Exit' button.
   * - Floating buttons: Re-center, Search.
   */
  const renderInternalDrivingOverlay = () => (
    <>
      <View style={[styles.topNavContainer, { paddingTop: insets.top }]}>
        <View style={styles.greenBanner}>
          <View style={styles.bannerMainContent}>
            <MaterialCommunityIcons name={nextTurn.icon} size={36} color="#fff" style={{ marginRight: 15 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.instructionMain} numberOfLines={2}>{nextTurn.instruction}</Text>
              <Text style={styles.instructionSub} numberOfLines={1}>{nextTurn.distance} • {nextTurn.subInstruction}</Text>
            </View>
            <TouchableOpacity style={styles.micButton}><Ionicons name="mic" size={24} color="#333" /></TouchableOpacity>
          </View>
          {routeStepsRef.current.length > currentStepIndexRef.current + 1 && (
            <View style={styles.thenBanner}><Text style={styles.thenText}>Next: {stripHtml(routeStepsRef.current[currentStepIndexRef.current + 1]?.html_instructions || "Arrive")}</Text></View>
          )}
        </View>
      </View>
      <View style={[styles.floatingRightButtons, { top: insets.top + 180 }]}>
        <TouchableOpacity style={styles.floatingCircleBtn}><MaterialCommunityIcons name="compass-outline" size={26} color="#333" /></TouchableOpacity>
        <TouchableOpacity style={styles.floatingCircleBtn} onPress={handleSearchNow}><Ionicons name="search" size={24} color="#333" /></TouchableOpacity>
      </View>
      <View style={[styles.recenterButtonPos, { bottom: 160 + insets.bottom }]}>
        <TouchableOpacity style={styles.recenterButton} onPress={() => {
          if (mapRef.current) mapRef.current.animateCamera({ center: latestDriverLocationRef.current, heading: smoothedHeadingRef.current, pitch: DRIVING_VIEW_CONFIG.pitch, zoom: DRIVING_VIEW_CONFIG.zoom, altitude: DRIVING_VIEW_CONFIG.altitude }, { duration: 500 });
        }}>
          <MaterialCommunityIcons name="navigation-variant" size={20} color="#1A73E8" />
          <Text style={styles.recenterText}>Re-center</Text>
        </TouchableOpacity>
      </View>
      <View style={[
        styles.bottomSheetNav,
        {
          paddingBottom: insets.bottom + 10,
          backgroundColor: isDark ? '#1E201E' : '#FFF',
          borderColor: colors.border,
          borderWidth: isDark ? 1 : 0
        }
      ]}>
        <View style={[styles.bottomSheetContent, { flex: 1, alignItems: 'flex-start', justifyContent: 'center' }]}>
          <View style={styles.bottomStats}>
            <Text style={[styles.bottomTimeBig, { color: colors.primary }]}>{routeInfo ? Math.ceil(routeInfo.duration) : 0} min</Text>
            <Text style={[styles.bottomTimeSmall, { color: colors.textSecondary }]}>{routeInfo ? (routeInfo.distance).toFixed(1) : 0} km remaining</Text>
          </View>
        </View>
        <TouchableOpacity
          style={[styles.arrivedButtonSmall, { backgroundColor: colors.primary }]}
          onPress={handleArrived}
        >
          <MaterialCommunityIcons name="map-marker-check" size={20} color="#fff" style={{ marginRight: 6 }} />
          <Text style={styles.arrivedButtonSmallText}>Arrived</Text>
        </TouchableOpacity>
      </View>
    </>
  );

  /**
   * Renders the panel when using External Maps (Google Maps app).
   * Shows a 'Trip in Progress' placeholder and 'I Have Arrived' button.
   * Includes a brief loading overlay when returning from background to prevent lag.
   */
  const renderTripInProgressPanel = () => (
    <View style={[styles.tripPanel, { paddingBottom: insets.bottom + 20 }]}>
      {isReturningFromBackground ? (
        <View style={{ alignItems: 'center', paddingVertical: 30 }}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.tripStatusText, { marginTop: 10 }]}>Resuming...</Text>
        </View>
      ) : (
        <>
          <View style={styles.tripHeader}>
            <View style={styles.pulsingDotContainer}>
              <View style={styles.pulsingDot} /><Text style={styles.tripStatusText}>Trip in Progress...</Text>
            </View>
            <TouchableOpacity style={styles.reopenMapsButton} onPress={openMapsNavigation}><MaterialCommunityIcons name="google-maps" size={20} color="#1A73E8" /><Text style={styles.reopenMapsText}>Open Maps</Text></TouchableOpacity>
          </View>
          <Text style={styles.tripSubText}>Navigation is active in Google Maps. Return here when you reach the location.</Text>
          <TouchableOpacity style={styles.arrivedButtonLarge} onPress={handleArrived}>
            <MaterialCommunityIcons name="map-marker-check" size={24} color="#fff" style={{ marginRight: 8 }} /><Text style={styles.buttonText}>I Have Arrived</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );

  /**
   * Renders the panel when the Collector has arrived at the location.
   * Offers 'Call', 'Chat', and 'Collected' (trigger weight modal) options.
   */
  const renderArrivedPanel = () => (
    <View style={[
      styles.arrivedPanel,
      {
        bottom: 100 + insets.bottom,
        backgroundColor: isDark ? 'rgba(30, 32, 30, 0.98)' : 'rgba(255, 255, 255, 0.98)',
        borderColor: colors.border,
        borderWidth: 1
      }
    ]}>
      <Text style={[styles.arrivedTitle, { color: colors.text }]}>You have arrived</Text>
      <Text style={[styles.arrivedSub, { color: colors.textSecondary }]}>at your Recycle-Go location</Text>
      <View style={{ flexDirection: 'row', gap: 10, width: '100%', marginTop: 5 }}>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={() => {
          if (activeJob?.phoneNumber) Linking.openURL(`tel:${activeJob.phoneNumber}`);
          else Alert.alert("No Phone", "Contributor hasn't provided a number");
        }}><Ionicons name="call" size={20} color={colors.text} /></TouchableOpacity>
        <TouchableOpacity style={[styles.contactButton, { backgroundColor: isDark ? '#2C2C2C' : '#F1F5F9' }]} onPress={() => setIsChatOpen(true)}><Ionicons name="chatbubble" size={20} color={colors.text} /></TouchableOpacity>
        <TouchableOpacity style={[styles.collectedButton, { backgroundColor: colors.primary }]} onPress={handleCollected}>
          <Text style={styles.buttonText}>Collected</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  /**
   * Renders the "Searching..." bottom sheet.
   * Shows a spinner, status text, and estimated wait time.
   */
  const renderSearchingPanel = () => (
    <View style={[styles.searchingPanel, { paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.searchingRow}>
        <ActivityIndicator size="large" color="#38761D" style={{ marginRight: 20 }} />
        <View style={{ flex: 1 }}>
          <Text style={styles.searchingTitle}>Searching...</Text>
          <Text style={styles.searchingSub}>Finding contributors</Text>
        </View>
        <View style={styles.estimatedBadge}>
          <Text style={styles.estimatedLabel}>ESTIMATED</Text>
          <Text style={styles.estimatedTime}>~ 4 min</Text>
        </View>
      </View>
    </View>
  );

  /**
   * Renders the full-screen success modal after a job is finished.
   * Shows the reward earned (e.g., +RM 5).
   */
  const renderCompletedScreen = () => (
    <Modal visible={true} animationType="slide" transparent={false}>
      <SafeAreaView style={[styles.completedContainer, { backgroundColor: colors.primary }]}>
        <View style={styles.completedHeader}>
          <MaterialCommunityIcons name="check-decagram" size={80} color="#FFF" />
          <Text style={styles.completedBrand}>RECYCLE-GO IMPACT</Text>
        </View>
        <View style={[styles.rewardCard, { backgroundColor: isDark ? '#1E1E1E' : '#FFF' }]}>
          <View style={styles.coinIcon}>
            <MaterialCommunityIcons name="tree" size={60} color={colors.primary} />
          </View>
          <Text style={[styles.rewardTitle, { color: colors.text }]}>Mission Accomplished!</Text>
          <Text style={[styles.rewardAmount, { color: colors.primary }]}>
            +{lastTransaction ? Math.round(lastTransaction.weight_kg * GameMechanics.POINTS.PER_KG) : 50} ECO-PTS
          </Text>
          <Text style={{ color: colors.textSecondary, textAlign: 'center', marginBottom: 20 }}>
            You saved ~{lastTransaction ? (lastTransaction.weight_kg * GameMechanics.POINTS.CO2_PER_KG).toFixed(1) : 2.5} kg of CO2 in this trip.
          </Text>
          <TouchableOpacity
            style={[styles.doneButton, { backgroundColor: colors.primary }]}
            onPress={() => {
              setActiveJob(null);
              setActiveQueue([]);
              setLastTransaction(null);
              setAppState('idle');
            }}
          >
            <Text style={styles.doneButtonText}>Back to Dashboard</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <CollectorMapLayer
        mapRef={mapRef}
        collectorMarkerRef={collectorMarkerRef}
        styles={styles}
        colors={colors}
        height={height}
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
        routeInfo={routeInfo}
        algorithmMode={algorithmMode}
        pulseValue={pulseValue}
        googleMapsApiKey={GOOGLE_MAPS_API_KEY}
        onMarkerPress={handleMarkerPress}
        onRouteReady={setRouteInfo}
        onRouteMetricsReady={handleRouteMetricsReady}
      />

      <ChatModal
        visible={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        messages={messages}
        currentUserId={collectorId}
        onSendMessage={handleSendMessage}
      />
      <WeightVerificationModal
        visible={isWeightModalOpen}
        onClose={() => {
          if (!hasPendingWeightConfirmation) {
            setIsWeightModalOpen(false);
          }
        }}
        actualWeight={actualWeight}
        onWeightChange={setActualWeight}
        onSubmit={submitWeight}
        onCancel={cancelWeightConfirmation}
        waitingForConfirmation={waitingForConfirmation}
      />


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
        styles={styles}
        colors={colors}
        isDark={isDark}
        availableJobs={availableJobs}
        onClose={() => {
          setShowContributorListModal(false);
          setAppState('idle');
          setAvailableJobs([]);
        }}
        onSelectContributor={handleSelectContributor}
      />

      {/* Top Right Utility Buttons */}
      <View style={[styles.topRightButtons, { top: 60 + insets.top }]}>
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
      {appState === 'idle' && (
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
      {appState === 'searching' && renderSearchingPanel()}
      {appState === 'request_received' && activeJob && (
        <CollectorRequestPopup
          styles={styles}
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
          onAcceptJob={handleAcceptJob}
          onDeclineJob={handleDeclineJob}
        />
      )}
      {appState === 'navigating' && renderNavigationPanel()}
      {appState === 'driving' && navigationMode === 'external' && renderTripInProgressPanel()}
      {appState === 'driving' && navigationMode === 'internal' && renderInternalDrivingOverlay()}
      {appState === 'arrived' && activeJob && !hasPendingWeightConfirmation && renderArrivedPanel()}
      {appState === 'completed' && renderCompletedScreen()}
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
          selectAlgorithmMode(mode);
          reoptimizeRoute(mode);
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

const styles = StyleSheet.create({
  // --- LAYOUT ---
  container: { flex: 1 },
  map: { ...StyleSheet.absoluteFillObject },
  loadingOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },

  // --- PREMIUM HEADER ---
  header: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 20, paddingBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 10 },
  searchButtonGradient: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 32, borderRadius: 30, shadowColor: '#4ade80', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
  searchButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },

  // --- BOTTOM SHEET (Standard) ---
  bottomSheet: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, shadowOpacity: 0.2, shadowRadius: 10, elevation: 20, maxHeight: '50%' },
  sheetTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 15 },

  // --- JOB CARD (List Item) ---
  jobCard: { flexDirection: 'row', backgroundColor: '#F5F5F5', padding: 15, borderRadius: 15, marginBottom: 10, alignItems: 'center' },
  jobIcon: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#E0E0E0', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  jobInfo: { flex: 1 },
  jobAddress: { fontSize: 16, fontWeight: '600', color: '#333' },
  jobMeta: { flexDirection: 'row', gap: 10, marginTop: 5 },
  chip: { backgroundColor: '#fff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, fontSize: 12, overflow: 'hidden', color: '#444' },
  jobDistance: { fontSize: 14, fontWeight: 'bold', color: '#555' },

  // --- REQUEST POPUP ---
  requestCard: { position: 'absolute', left: 15, right: 15, borderRadius: 32, padding: 24, shadowOpacity: 0.3, shadowRadius: 20, elevation: 15, borderWidth: 1 },
  requestHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  requestAvatar: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: '#FFF' },
  requestAddress: { fontSize: 18, fontWeight: '900', letterSpacing: -0.5 },
  requestDistance: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  queueBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  queueText: { fontSize: 11, fontWeight: '900' },

  algoTogglePill: { flexDirection: 'row', borderRadius: 16, padding: 4, marginBottom: 20, position: 'relative', overflow: 'hidden' },
  algoSelectionThumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8 },
  algoOption: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', zIndex: 1 },
  algoText: { fontSize: 14, fontWeight: '700' },

  requestButtons: { flexDirection: 'row', gap: 12 },
  acceptButton: { flex: 1, paddingVertical: 18, borderRadius: 20, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, elevation: 5 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '900', letterSpacing: 0.5 },

  // --- NAVIGATION PANEL ---
  navPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 24, paddingTop: 10, borderTopLeftRadius: 36, borderTopRightRadius: 36, shadowOpacity: 0.2, shadowRadius: 20, elevation: 25 },
  dragHandle: { width: 36, height: 4, backgroundColor: '#E2E8F0', borderRadius: 2, alignSelf: 'center', marginBottom: 15 },
  navHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  navAvatar: { width: 50, height: 50, borderRadius: 25 },
  navName: { fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  navSub: { fontSize: 11, fontWeight: '900', letterSpacing: 1, marginTop: 4 },
  statsContainer: { alignItems: 'flex-end' },
  navTime: { fontSize: 20, fontWeight: '900' },
  navDist: { fontSize: 13, fontWeight: '700' },

  impactHighlight: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 16, marginBottom: 20 },
  impactHighlightText: { fontSize: 13, fontWeight: '800' },

  optimizationStats: { padding: 16, borderRadius: 20, marginBottom: 24, borderWidth: 1 },
  optTitle: { fontSize: 11, fontWeight: '900', letterSpacing: 1, marginBottom: 12 },
  optItem: { alignItems: 'flex-start' },
  optLabel: { fontSize: 10, fontWeight: '900', color: '#64748B', letterSpacing: 0.5 },
  optValue: { fontSize: 17, fontWeight: '900', marginTop: 2 },

  contactButton: { width: 56, height: 56, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  startRideButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 20, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, elevation: 8 },

  // --- INTERNAL NAV OVERLAY ---
  topNavContainer: { position: 'absolute', top: 50, left: 20, right: 20, zIndex: 10 },
  greenBanner: { backgroundColor: '#10B981', borderRadius: 24, padding: 20, shadowOpacity: 0.3, shadowRadius: 20, elevation: 12 },
  bannerMainContent: { flexDirection: 'row', alignItems: 'center' },
  instructionMain: { flex: 1, color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  instructionSub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '600', marginTop: 4 },
  micButton: { width: 44, height: 44, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  thenBanner: { marginTop: -10, backgroundColor: '#065F46', paddingTop: 20, paddingBottom: 10, paddingHorizontal: 20, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, zIndex: -1 },
  thenText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  floatingRightButtons: { position: 'absolute', right: 20, gap: 16 },
  floatingCircleBtn: { width: 52, height: 52, backgroundColor: '#fff', borderRadius: 26, justifyContent: 'center', alignItems: 'center', shadowOpacity: 0.2, shadowRadius: 10, elevation: 8 },

  recenterButtonPos: { position: 'absolute', left: 20 },
  recenterButton: { flexDirection: 'row', backgroundColor: '#fff', paddingVertical: 12, paddingHorizontal: 18, borderRadius: 25, alignItems: 'center', shadowOpacity: 0.2, elevation: 8 },
  recenterText: { marginLeft: 8, fontWeight: '800', fontSize: 13, color: '#333' },

  bottomSheetNav: { position: 'absolute', bottom: 20, left: 20, right: 20, backgroundColor: '#fff', borderRadius: 28, padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowOpacity: 0.2, shadowRadius: 20, elevation: 15 },
  bottomSheetContent: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  altRouteButton: { padding: 8 },
  bottomStats: { alignItems: 'center' },
  bottomTimeBig: { fontSize: 28, fontWeight: '900', color: '#10B981', letterSpacing: -1 },
  bottomTimeSmall: { fontSize: 14, fontWeight: '700', color: '#64748B' },
  exitButton: { width: 52, height: 52, backgroundColor: '#F1F5F9', borderRadius: 26, justifyContent: 'center', alignItems: 'center' },
  arrivedButtonSmall: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#10B981',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5
  },
  arrivedButtonSmallText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3
  },

  // --- TRIP PANELS ---
  tripPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', padding: 30, borderTopLeftRadius: 40, borderTopRightRadius: 40, shadowOpacity: 0.2, elevation: 25 },
  tripHeader: { alignItems: 'center', marginBottom: 25 },
  pulsingDotContainer: { width: 72, height: 72, backgroundColor: '#ECFDF5', borderRadius: 36, justifyContent: 'center', alignItems: 'center', marginBottom: 15 },
  pulsingDot: { width: 24, height: 24, backgroundColor: '#10B981', borderRadius: 12 },
  tripStatusText: { fontSize: 22, fontWeight: '900', color: '#0F172A', letterSpacing: -0.5 },
  tripSubText: { color: '#64748B', textAlign: 'center', fontSize: 15, lineHeight: 22 },
  reopenMapsButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EFF6FF', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 25, marginTop: 20 },
  reopenMapsText: { color: '#2563EB', fontWeight: '800', marginLeft: 10 },

  searchingPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', padding: 32, borderTopLeftRadius: 40, borderTopRightRadius: 40, shadowOpacity: 0.1, elevation: 20 },
  searchingRow: { flexDirection: 'row', alignItems: 'center' },
  searchingTitle: { fontSize: 26, fontWeight: '900', color: '#0F172A', letterSpacing: -0.5 },
  searchingSub: { fontSize: 16, color: '#64748B', marginTop: 4, fontWeight: '600' },
  estimatedBadge: { backgroundColor: '#F8FAFC', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  estimatedLabel: { fontSize: 10, color: '#94A3B8', fontWeight: '900', letterSpacing: 1 },
  estimatedTime: { fontSize: 18, fontWeight: '900', color: '#0F172A', marginTop: 2 },

  arrivedPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', padding: 32, borderTopLeftRadius: 40, borderTopRightRadius: 40, alignItems: 'center', shadowOpacity: 0.2, elevation: 25 },
  arrivedTitle: { fontSize: 28, fontWeight: '900', marginBottom: 8, color: '#0F172A', letterSpacing: -1 },
  arrivedSub: { fontSize: 16, color: '#64748B', marginBottom: 30, textAlign: 'center', fontWeight: '500' },
  arrivedButtonLarge: { width: '100%', paddingVertical: 18, borderRadius: 24, alignItems: 'center', shadowColor: '#10B981', shadowOpacity: 0.3, shadowRadius: 15, elevation: 10 },
  collectedButton: { flex: 1, paddingVertical: 18, borderRadius: 20, alignItems: 'center', shadowColor: '#10B981', shadowOpacity: 0.2, shadowRadius: 10, elevation: 8 },

  completedContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  completedHeader: { alignItems: 'center', marginBottom: 48 },
  completedBrand: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '900', letterSpacing: 3, marginTop: 16 },
  rewardCard: { borderRadius: 40, padding: 40, width: '100%', alignItems: 'center', shadowOpacity: 0.4, shadowRadius: 25, elevation: 15 },
  coinIcon: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#F0FDF4', justifyContent: 'center', alignItems: 'center', marginBottom: 24 },
  rewardTitle: { fontSize: 26, fontWeight: '900', marginBottom: 12, letterSpacing: -0.5 },
  rewardAmount: { fontSize: 44, fontWeight: '900', marginBottom: 16, letterSpacing: -2 },
  completedFooter: { width: '100%', marginTop: 24 },
  finishButton: { backgroundColor: 'rgba(255,255,255,0.15)', paddingVertical: 20, borderRadius: 24, alignItems: 'center', width: '100%' },
  doneButton: { paddingVertical: 18, paddingHorizontal: 48, borderRadius: 24, marginTop: 10, shadowOpacity: 0.3, shadowRadius: 10, elevation: 5 },
  doneButtonText: { color: '#fff', fontSize: 18, fontWeight: '900' },

  // --- MODALS (WEIGHT & CHAT) ---
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  weightCard: { width: '85%', backgroundColor: '#fff', borderRadius: 20, padding: 25, alignItems: 'center', shadowOpacity: 0.25, shadowRadius: 10, elevation: 20 },
  weightTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 10 },
  weightSub: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 20 },
  inputRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  weightInput: { fontSize: 40, fontWeight: 'bold', color: '#333', borderBottomWidth: 2, paddingHorizontal: 10, textAlign: 'center', minWidth: 100 },
  unitText: { fontSize: 24, fontWeight: 'bold', color: '#666', marginLeft: 10 },
  confirmWeightBtn: { backgroundColor: '#38761D', paddingVertical: 15, paddingHorizontal: 40, borderRadius: 30, width: '100%', alignItems: 'center' },
  confirmWeightText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  cancelLink: { marginTop: 15, padding: 10 },

  chatHeader: { flexDirection: 'row', alignItems: 'center', padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee' },
  chatTitle: { fontSize: 18, fontWeight: 'bold', flex: 1, marginLeft: 10 },

  // --- SAFETY TOOLTIP ---
  safetyTooltip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 16,
    marginBottom: 10,
    maxWidth: 200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  safetyTooltipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tooltipArrow: {
    position: 'absolute',
    bottom: -8,
    right: 20,
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },

  closeChatBtn: { padding: 5 },
  msgBubble: { padding: 12, borderRadius: 15, marginBottom: 10, maxWidth: '80%' },
  msgBubbleMe: { alignSelf: 'flex-end', backgroundColor: '#DCF8C6' },
  msgBubbleThem: { alignSelf: 'flex-start', backgroundColor: '#F0F0F0' },
  msgText: { fontSize: 16 },
  msgTime: { fontSize: 10, color: '#999', alignSelf: 'flex-end', marginTop: 4 },
  chatInputContainer: { flexDirection: 'row', padding: 10, borderTopWidth: 1, borderTopColor: '#eee' },
  chatInput: { flex: 1, backgroundColor: '#F5F5F5', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 10, marginRight: 10 },
  sendBtn: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10 },

  // --- GENERAL ---
  bottomNav: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 10,
    height: 68,
    borderRadius: 34,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 10,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
  },
  navItem: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  navLabel: { fontSize: 10, fontWeight: '700', marginTop: 2 },
  centerContent: { justifyContent: 'center', alignItems: 'center' },
  truckIconContainer: { width: 80, height: 80, backgroundColor: 'rgba(56, 118, 29, 0.3)', borderRadius: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
  distanceBadge: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  distanceText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  // --- NEW PIN MARKER ---
  jobMarkerContainer: {
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 8,
  },
  jobMarkerPin: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pinPointer: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -2,
  },
  pulseRing: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
  },
  tapHint: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 4,
  },
  tapHintText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '900',
  },

  jobMarker: { alignItems: 'center' },
  topRightButtons: { position: 'absolute', right: 20, gap: 10, alignItems: 'center' },
  idleOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 110 },

  // --- CONTRIBUTOR LIST MODAL ---
  contributorModalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  contributorModalContent: { maxHeight: '70%', borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 12 },
  contributorModalHeader: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 8 },
  contributorModalTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  contributorModalSubtitle: { fontSize: 14, fontWeight: '600', marginTop: 4 },
  contributorModalClose: { position: 'absolute', top: 20, right: 20, padding: 8, zIndex: 10 },
  contributorListContent: { paddingHorizontal: 16, paddingBottom: 40 },
  contributorItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderRadius: 16, marginBottom: 12, borderWidth: 1 },
  contributorItemLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  contributorAvatar: { width: 50, height: 50, borderRadius: 25, marginRight: 12 },
  contributorInfo: { flex: 1 },
  contributorName: { fontSize: 16, fontWeight: '800', marginBottom: 2 },
  contributorAddress: { fontSize: 12, fontWeight: '500', marginBottom: 6 },
  contributorTags: { flexDirection: 'row', gap: 8 },
  distanceTag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, gap: 4 },
  distanceTagText: { fontSize: 11, fontWeight: '700' },
  contributorItemRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  contributorIndex: { fontSize: 12, fontWeight: '700' }
});
