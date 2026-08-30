import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { PanResponder } from 'react-native';
import { solveRealTSP, type Point, type RouteMetrics } from '../../lib/algorithmsCameraReady';
import type { Job } from '../../types';
import type { AlgorithmMode, Coordinate } from '../../types/collector';

interface UseCollectorNavigationOptions {
  activeQueue: Job[];
  getCurrentLocation: () => Coordinate;
  googleMapsApiKey: string;
  setActiveQueue: Dispatch<SetStateAction<Job[]>>;
  setRouteMetrics: Dispatch<SetStateAction<RouteMetrics | null>>;
  setActiveJob: Dispatch<SetStateAction<Job | null>>;
  onOptimizationSuccess?: () => void;
  onOptimizationError?: (error: unknown) => void;
}

export function useCollectorNavigation({
  activeQueue,
  getCurrentLocation,
  googleMapsApiKey,
  setActiveQueue,
  setRouteMetrics,
  setActiveJob,
  onOptimizationSuccess,
  onOptimizationError,
}: UseCollectorNavigationOptions) {
  const [algorithmMode, setAlgorithmMode] = useState<AlgorithmMode>('standard');
  const [algoToggleWidth, setAlgoToggleWidth] = useState(0);
  const [algoThumbX, setAlgoThumbX] = useState(0);
  const algorithmModeRef = useRef<AlgorithmMode>('standard');
  const algoToggleWidthRef = useRef(0);
  const algoDragStartRef = useRef(0);
  const routeOptimizationInFlightRef = useRef(false);

  const getAlgoThumbTravel = () => Math.max(0, (algoToggleWidthRef.current - 8) / 2);

  const selectAlgorithmMode = (mode: AlgorithmMode) => {
    algorithmModeRef.current = mode;
    setAlgorithmMode(mode);
    setAlgoThumbX(mode === 'green' ? getAlgoThumbTravel() : 0);
  };

  const algorithmModeSwipeResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gestureState) =>
      Math.abs(gestureState.dx) > 4 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy),
    onPanResponderGrant: () => {
      algoDragStartRef.current = algorithmModeRef.current === 'green' ? getAlgoThumbTravel() : 0;
    },
    onPanResponderMove: (_, gestureState) => {
      const travel = getAlgoThumbTravel();
      const nextX = Math.min(travel, Math.max(0, algoDragStartRef.current + gestureState.dx));
      setAlgoThumbX(nextX);
    },
    onPanResponderRelease: (_, gestureState) => {
      const travel = getAlgoThumbTravel();
      const finalX = Math.min(travel, Math.max(0, algoDragStartRef.current + gestureState.dx));
      selectAlgorithmMode(finalX > travel / 2 ? 'green' : 'standard');
    },
    onPanResponderTerminate: () => {
      setAlgoThumbX(algorithmModeRef.current === 'green' ? getAlgoThumbTravel() : 0);
    },
  })).current;

  const reoptimizeRoute = async (mode: AlgorithmMode) => {
    if (activeQueue.length < 2 || routeOptimizationInFlightRef.current) return;

    routeOptimizationInFlightRef.current = true;
    const currentLocation = getCurrentLocation();
    const startPoint: Point = {
      id: 'start',
      latitude: currentLocation.latitude,
      longitude: currentLocation.longitude,
    };

    try {
      const result = await solveRealTSP(startPoint, activeQueue, googleMapsApiKey, mode);
      const optimizedJobs = result.path
        .slice(1)
        .map((point: Point) => activeQueue.find((job: Job) => job.id === point.id))
        .filter(Boolean) as Job[];

      setActiveQueue(optimizedJobs);
      setRouteMetrics(result.metrics);
      setActiveJob(optimizedJobs[0]);
      onOptimizationSuccess?.();
    } catch (error) {
      console.error('Optimization failed:', error);
      onOptimizationError?.(error);
    } finally {
      routeOptimizationInFlightRef.current = false;
    }
  };

  return {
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
  };
}
