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
  useEffect(() => {
    if (activeJob && (appState === 'request_received' || appState === 'arrived')) {
      const hazardousFound: string[] = [];
      const adviceGiven: string[] = [];

      activeJob.wasteType.forEach(type => {
        const lowerType = type.toLowerCase();
        for (const [key, advice] of Object.entries((GameMechanics as any).SAFETY_ADVICE || {})) {
          if (lowerType.includes(key) && !adviceGiven.includes(advice as string)) {
            hazardousFound.push(type);
            adviceGiven.push(advice as string);
          }
        }
      });

      if (hazardousFound.length > 0) {
        const briefMsg = `âš ï¸ Safety: ${hazardousFound[0]}${hazardousFound.length > 1 ? '...' : ''}`;
        const fullMsg = `âš ï¸ Safety Alert! This pickup contains ${hazardousFound.join(', ')}.\n\nAdvice: ${adviceGiven.join('\n')}`;

        setInitialEcoBotMsg(fullMsg);
        setTooltipText(briefMsg);
        setShowSafetyTooltip(true);

        setTimeout(() => setShowSafetyTooltip(false), 6000);
      }
    }
  }, [activeJob, appState, setInitialEcoBotMsg, setShowSafetyTooltip, setTooltipText]);
}
