import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

export type Coordinate = { latitude: number; longitude: number };

export type NavigationMode = 'internal' | 'external';

export type AlgorithmMode = 'standard' | 'green';

export interface NextTurn {
  instruction: string;
  subInstruction: string;
  distance: string;
  icon: ComponentProps<typeof MaterialCommunityIcons>['name'];
}

export interface RouteStep {
  html_instructions: string;
  duration?: { value: number };
  start_location?: { lat: number; lng: number };
  distance: {
    text: string;
    value: number;
  };
  end_location: {
    lat: number;
    lng: number;
  };
  maneuver?: string;
}

export interface DirectionsLeg {
  distance?: { value?: number };
  duration?: { value?: number };
  steps?: RouteStep[];
}
