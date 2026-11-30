import type { PointOfInterest } from './poi';
import type { SpaceId } from './spaces';

export type LocalRouteEdge = {
  spaceId: SpaceId;
  from: string;
  to: string;
  cost: number;
  calibration: 'estimated' | 'calibrated';
};

/** Dijkstra route through user-entered POIs. Only measured links are traversable. */
export function findLocalRoute(start: string, end: string, points: PointOfInterest[], edges: LocalRouteEdge[], spaceId: SpaceId): PointOfInterest[] | null {
  if (start === end) { const point = points.find(item => item.id === start && item.spaceId === spaceId && item.calibration === 'calibrated'); return point ? [point] : null; }
  const inSpace = new Map(points.filter(point => point.spaceId === spaceId && point.calibration === 'calibrated').map(point => [point.id, point]));
  if (!inSpace.has(start) || !inSpace.has(end)) return null;
  const available = edges.filter(edge => edge.spaceId === spaceId && edge.calibration === 'calibrated' && inSpace.has(edge.from) && inSpace.has(edge.to) && Number.isFinite(edge.cost) && edge.cost > 0);
  const open = new Set([start]); const cameFrom = new Map<string, string>(); const distance = new Map([[start, 0]]);
  while (open.size) {
    let current = ''; let best = Infinity;
    for (const id of open) if ((distance.get(id) ?? Infinity) < best) { current = id; best = distance.get(id)!; }
    if (current === end) {
      const path = [end]; while (cameFrom.has(path[0])) path.unshift(cameFrom.get(path[0])!);
      return path.map(id => inSpace.get(id)!);
    }
    open.delete(current);
    for (const edge of available) {
      const next = edge.from === current ? edge.to : edge.to === current ? edge.from : null;
      if (!next) continue;
      const candidate = best + edge.cost;
      if (candidate < (distance.get(next) ?? Infinity)) { distance.set(next, candidate); cameFrom.set(next, current); open.add(next); }
    }
  }
  return null;
}
