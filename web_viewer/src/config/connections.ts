import type { SpaceId } from './spaces';

export type CameraPose = {
  position: [number, number, number];
  rotation: [number, number, number]; // pitch, yaw, roll in radians
};

export type ConnectionStatus = 'metadata-start' | 'unconfigured' | 'estimated' | 'calibrated';

export type SpaceConnection = {
  id: string;
  label: string;
  from: SpaceId;
  to: SpaceId;
  fromPose: CameraPose | null;
  toPose: CameraPose | null;
  status: ConnectionStatus;
  source: string;
};

/**
 * COLMAP registered image 1 camera centres and headings, transformed into the
 * same local app coordinates used by the source RGB point clouds. The positions
 * are reconstruction starts, not surveyed floor-level or building coordinates.
 */
export const reconstructionStarts: Partial<Record<SpaceId, CameraPose>> = {
  'corridor-626': { position: [-2.62375, 0.18429, -3.59220], rotation: [-0.171, -2.616, 0] },
  'corridor-822': { position: [8.15501, 0.25984, 3.23906], rotation: [-0.103, 1.044, 0] },
  'yoga-corridor': { position: [1.80205, -0.01487, -0.16705], rotation: [0.053, 2.293, 0] },
  lift: { position: [-0.25046, 0.49543, 0.84602], rotation: [-0.492, 0.569, 0] },
};

/** The lift destinations are supported by the user's stated route and COLMAP camera-start metadata. */
export const initialConnections: SpaceConnection[] = [
  { id: 'lift-corridor-626', label: 'Lift ↔ Corridor 626', from: 'lift', to: 'corridor-626', fromPose: reconstructionStarts.lift!, toPose: reconstructionStarts['corridor-626']!, status: 'metadata-start', source: 'COLMAP sparse_text/images.txt, registered image 1 in both scans; user-designated lift/corridor relationship' },
  { id: 'lift-corridor-822', label: 'Lift ↔ Corridor 822', from: 'lift', to: 'corridor-822', fromPose: reconstructionStarts.lift!, toPose: reconstructionStarts['corridor-822']!, status: 'metadata-start', source: 'COLMAP sparse_text/images.txt, registered image 1 in both scans; user-designated lift/corridor relationship' },
  { id: 'lift-yoga-corridor', label: 'Lift ↔ Yoga Hall Corridor', from: 'lift', to: 'yoga-corridor', fromPose: reconstructionStarts.lift!, toPose: reconstructionStarts['yoga-corridor']!, status: 'metadata-start', source: 'COLMAP sparse_text/images.txt, registered image 1 in both scans; user-designated lift/corridor relationship' },
  { id: 'corridor-626-room-626', label: 'Corridor 626 ↔ Room 626', from: 'corridor-626', to: 'room-626', fromPose: null, toPose: null, status: 'unconfigured', source: 'Specified dense brown-point landmark; exact paired coordinates require landmark calibration' },
  { id: 'corridor-822-room-822', label: 'Corridor 822 ↔ Room 822', from: 'corridor-822', to: 'room-822', fromPose: null, toPose: null, status: 'unconfigured', source: 'Specified left-side dense brown-point landmark; exact paired coordinates require landmark calibration' },
  { id: 'yoga-corridor-yoga-hall', label: 'Yoga Hall Corridor ↔ Yoga Hall', from: 'yoga-corridor', to: 'yoga-hall', fromPose: null, toPose: null, status: 'unconfigured', source: 'Specified right-side dense brown-point landmark; exact paired coordinates require landmark calibration' },
];

export function isUsableConnection(connection: SpaceConnection): boolean {
  return connection.fromPose !== null && connection.toPose !== null &&
    (connection.status === 'metadata-start' || connection.status === 'calibrated');
}
