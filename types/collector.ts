export type Coordinate = { latitude: number; longitude: number };

export type NavigationMode = 'internal' | 'external';

export type AlgorithmMode = 'standard' | 'green';

export interface NextTurn {
  instruction: string;
  subInstruction: string;
  distance: string;
  icon: any;
}
