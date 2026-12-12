import { useCollectorText } from './useCollectorText';
import { useEffect } from 'react';
import { GameMechanics } from '../../constants/GameMechanics';
import type { CollectorAppState, Job } from '../../types';

interface UseCollectorSafetyAdvisorOptions {
  activeJob: Job | null;
  appState: CollectorAppState;
  setInitialEcoBotMsg: (message: string | undefined) => void;
  setTooltipText: (text: string) => void;
  setShowSafetyTooltip: (visible: boolean) => void;
}

export function useCollectorSafetyAdvisor({
  activeJob,
  appState,
  setInitialEcoBotMsg,
  setTooltipText,
  setShowSafetyTooltip,
}: UseCollectorSafetyAdvisorOptions) {
  const copy = useCollectorText();
  useEffect(() => {
    setShowSafetyTooltip(false);
    if (activeJob && (appState === 'request_received' || appState === 'arrived')) {
      const hazardousFound: string[] = [];
      const adviceGiven: string[] = [];

      activeJob.wasteType.forEach(type => {
        const lowerType = type.toLowerCase();
        for (const key of Object.keys(GameMechanics.SAFETY_ADVICE)) {
          const advice = copy(key === 'glass' || key === 'metal' ? key : 'battery');
          if (lowerType.includes(key) && !adviceGiven.includes(advice)) {
            hazardousFound.push(type);
            adviceGiven.push(advice);
          }
        }
      });

      if (hazardousFound.length > 0) {
        const briefMsg = '⚠ ' + copy('safety') + ' · ' + hazardousFound[0];
        const fullMsg = copy('safety') + ' · ' + hazardousFound.join(', ') + '\n\n' + adviceGiven.join('\n');

        setInitialEcoBotMsg(fullMsg);
        setTooltipText(briefMsg);
        setShowSafetyTooltip(true);

        const timer = setTimeout(() => setShowSafetyTooltip(false), 6000);
        return () => clearTimeout(timer);
      }
    }
  }, [copy, activeJob, appState, setInitialEcoBotMsg, setShowSafetyTooltip, setTooltipText]);
}
