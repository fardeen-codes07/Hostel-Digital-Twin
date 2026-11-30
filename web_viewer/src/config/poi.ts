import type { SpaceId } from './spaces.ts';

export type PointOfInterest = {
  id: string;
  spaceId: SpaceId;
  name: string;
  description: string;
  category: 'entrance' | 'lift' | 'landmark' | 'custom';
  position: [number, number, number];
  visibility: boolean;
  calibration: 'estimated' | 'calibrated';
};

// Positions are not in the source inventory; the user supplies POIs in the app.
export const initialPointsOfInterest: PointOfInterest[] = [];
