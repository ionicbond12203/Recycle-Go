import { useCallback, useMemo, useState } from 'react';
import { PanResponder } from 'react-native';
import type { AlgorithmMode } from '../../types/collector';

export function useCollectorNavigation() {
  const [algorithmMode, setAlgorithmMode] = useState<AlgorithmMode>('standard');
  const [algoToggleWidth, setAlgoToggleWidth] = useState(0);
  const [dragX, setDragX] = useState<number | null>(null);
  const travel = Math.max(0, (algoToggleWidth - 8) / 2);
  const startX = algorithmMode === 'green' ? travel : 0;

  const selectAlgorithmMode = useCallback((mode: AlgorithmMode) => {
    setAlgorithmMode(mode);
    setDragX(null);
  }, []);

  // Keep the same responder throughout a drag, including thumb position updates.
  const algorithmModeSwipeResponder = useMemo(() => {
    const position = (dx: number) => Math.min(travel, Math.max(0, startX + dx));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        Math.abs(dx) > 4 && Math.abs(dx) > Math.abs(dy),
      onPanResponderMove: (_, { dx }) => setDragX(position(dx)),
      onPanResponderRelease: (_, { dx }) => {
        selectAlgorithmMode(position(dx) > travel / 2 ? 'green' : 'standard');
      },
      onPanResponderTerminate: () => setDragX(null),
    });
  }, [selectAlgorithmMode, startX, travel]);

  return {
    algorithmMode,
    algoToggleWidth,
    algoThumbX: dragX ?? startX,
    algorithmModeSwipeResponder,
    selectAlgorithmMode,
    setAlgoToggleWidth,
  };
}
