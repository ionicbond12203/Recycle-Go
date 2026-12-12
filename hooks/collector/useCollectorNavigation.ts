import { useRef, useState } from 'react';
import { PanResponder } from 'react-native';
import type { AlgorithmMode } from '../../types/collector';

export function useCollectorNavigation() {
  const [algorithmMode, setAlgorithmMode] = useState<AlgorithmMode>('standard');
  const [algoToggleWidth, setAlgoToggleWidth] = useState(0);
  const [algoThumbX, setAlgoThumbX] = useState(0);
  const algorithmModeRef = useRef<AlgorithmMode>('standard');
  const algoToggleWidthRef = useRef(0);
  const algoDragStartRef = useRef(0);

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
  };
}
