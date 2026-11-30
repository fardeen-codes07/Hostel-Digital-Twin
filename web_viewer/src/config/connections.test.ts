import { describe, expect, it } from 'vitest';
import { initialConnections, isUsableConnection, reconstructionStarts } from './connections';

describe('reconstruction navigation connections', () => {
  it('links the lift to the three registered corridor camera starts', () => {
    const liftLinks = initialConnections.filter(connection => connection.from === 'lift');
    expect(liftLinks).toHaveLength(3);
    for (const link of liftLinks) {
      expect(link.status).toBe('metadata-start');
      expect(link.fromPose).toEqual(reconstructionStarts.lift);
      expect(link.toPose).toEqual(reconstructionStarts[link.to]);
      expect(isUsableConnection(link)).toBe(true);
    }
  });

  it('keeps room transitions unavailable until both doorway endpoints are calibrated', () => {
    const roomLinks = initialConnections.filter(connection => connection.to === 'room-626' || connection.to === 'room-822' || connection.to === 'yoga-hall');
    expect(roomLinks).toHaveLength(3);
    for (const link of roomLinks) {
      expect(link.status).toBe('unconfigured');
      expect(link.fromPose).toBeNull();
      expect(link.toPose).toBeNull();
      expect(isUsableConnection(link)).toBe(false);
    }
  });
});
