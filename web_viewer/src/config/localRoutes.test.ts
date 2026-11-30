import { describe, expect, it } from 'vitest';
import { findLocalRoute, type LocalRouteEdge } from './localRoutes';
import type { PointOfInterest } from './poi';

const points: PointOfInterest[] = [
  { id: 'door', spaceId: 'room-626', name: 'Door', description: '', category: 'entrance', position: [0, 0, 0], visibility: true, calibration: 'calibrated' },
  { id: 'desk', spaceId: 'room-626', name: 'Desk', description: '', category: 'landmark', position: [2, 0, 0], visibility: true, calibration: 'calibrated' },
  { id: 'bed', spaceId: 'room-626', name: 'Bed', description: '', category: 'landmark', position: [4, 0, 0], visibility: true, calibration: 'calibrated' },
  { id: 'lift', spaceId: 'lift', name: 'Lift', description: '', category: 'lift', position: [0, 0, 0], visibility: true, calibration: 'calibrated' },
];
const link = (from: string, to: string, cost: number, calibration: 'estimated' | 'calibrated' = 'calibrated'): LocalRouteEdge => ({ spaceId: 'room-626', from, to, cost, calibration });

describe('within-space routes', () => {
  it('routes over measured POI links and chooses the least-cost path', () => {
    expect(findLocalRoute('door', 'bed', points, [link('door', 'desk', 2), link('desk', 'bed', 2), link('door', 'bed', 10)], 'room-626')?.map(point => point.id)).toEqual(['door', 'desk', 'bed']);
  });
  it('does not use estimated POIs or estimated and cross-space links', () => {
    expect(findLocalRoute('door', 'bed', points, [link('door', 'desk', 2, 'estimated'), link('desk', 'bed', 2)], 'room-626')).toBeNull();
    expect(findLocalRoute('door', 'lift', points, [link('door', 'lift', 1)], 'room-626')).toBeNull();
    expect(findLocalRoute('door', 'bed', points.map(point => point.id === 'door' ? { ...point, calibration: 'estimated' } : point), [link('door', 'desk', 2), link('desk', 'bed', 2)], 'room-626')).toBeNull();
  });
  it('returns a one-point route when start and end match', () => {
    expect(findLocalRoute('door', 'door', points, [], 'room-626')?.map(point => point.id)).toEqual(['door']);
    expect(findLocalRoute('door', 'door', points.map(point => point.id === 'door' ? { ...point, calibration: 'estimated' as const } : point), [], 'room-626')).toBeNull();
  });
});
