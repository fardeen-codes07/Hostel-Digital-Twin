import type { PointOfInterest } from './poi';

export type RouteWaypoint = { id: string; position: [number, number, number]; label: string };
export type BlockedZone = { id: string; x: number; z: number; radius: number; label: string };
export type SpaceRouteOverrides = { waypoints: RouteWaypoint[]; blockedZones: BlockedZone[] };
export type LocalRouteResult = {
  status: 'direct' | 'approximate' | 'unavailable';
  path: [number, number, number][];
  straightDistance: number;
  walkingDistance: number;
  segments: number;
  reason: string;
};

const CELL = 0.25;
const OBSTACLE_CLEARANCE = 0.2;
const distance3 = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function insideZone(x: number, z: number, zone: BlockedZone): boolean {
  return Math.hypot(x - zone.x, z - zone.z) <= zone.radius + OBSTACLE_CLEARANCE;
}

function segmentClear(a: number[], b: number[], zones: BlockedZone[]): boolean {
  for (const zone of zones) {
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const denominator = dx * dx + dz * dz;
    const t = denominator ? Math.max(0, Math.min(1, ((zone.x - a[0]) * dx + (zone.z - a[2]) * dz) / denominator)) : 0;
    if (insideZone(a[0] + t * dx, a[2] + t * dz, zone)) return false;
  }
  return true;
}

function astar(start: number[], end: number[], zones: BlockedZone[]): [number, number, number][] | null {
  if (zones.some(zone => insideZone(start[0], start[2], zone) || insideZone(end[0], end[2], zone))) return null;
  const margin = Math.max(1.5, ...zones.map(zone => zone.radius + 1));
  const minX = Math.min(start[0], end[0], ...zones.map(zone => zone.x)) - margin;
  const maxX = Math.max(start[0], end[0], ...zones.map(zone => zone.x)) + margin;
  const minZ = Math.min(start[2], end[2], ...zones.map(zone => zone.z)) - margin;
  const maxZ = Math.max(start[2], end[2], ...zones.map(zone => zone.z)) + margin;
  const width = Math.ceil((maxX - minX) / CELL) + 1, height = Math.ceil((maxZ - minZ) / CELL) + 1;
  if (width * height > 200_000) return null;
  const toCell = (x: number, z: number) => [Math.max(0, Math.min(width - 1, Math.round((x - minX) / CELL))), Math.max(0, Math.min(height - 1, Math.round((z - minZ) / CELL)))] as const;
  const startCell = toCell(start[0], start[2]), endCell = toCell(end[0], end[2]);
  const key = (x: number, z: number) => z * width + x;
  const open = new Set<number>([key(...startCell)]), cameFrom = new Map<number, number>();
  const g = new Map<number, number>([[key(...startCell), 0]]), f = new Map<number, number>();
  const heuristic = (x: number, z: number) => Math.hypot(endCell[0] - x, endCell[1] - z);
  f.set(key(...startCell), heuristic(...startCell));
  const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const;
  let final = -1, iterations = 0;
  while (open.size && iterations++ < width * height) {
    let current = -1, best = Infinity;
    for (const item of open) { const score = f.get(item) ?? Infinity; if (score < best) { current = item; best = score; } }
    if (current < 0) break;
    const cx = current % width, cz = Math.floor(current / width);
    if (cx === endCell[0] && cz === endCell[1]) { final = current; break; }
    open.delete(current);
    for (const [dx,dz] of directions) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
      const wx = minX + nx * CELL, wz = minZ + nz * CELL;
      if (zones.some(zone => insideZone(wx, wz, zone))) continue;
      if (dx && dz && (zones.some(zone => insideZone(minX + (cx + dx) * CELL, minZ + cz * CELL, zone)) || zones.some(zone => insideZone(minX + cx * CELL, minZ + (cz + dz) * CELL, zone)))) continue;
      const next = key(nx,nz), tentative = (g.get(current) ?? Infinity) + (dx && dz ? Math.SQRT2 : 1);
      if (tentative >= (g.get(next) ?? Infinity)) continue;
      cameFrom.set(next,current);g.set(next,tentative);f.set(next,tentative+heuristic(nx,nz));open.add(next);
    }
  }
  if (final < 0) return null;
  const cells: [number,number][] = [];
  for (let item=final;;item=cameFrom.get(item)!) { cells.unshift([item%width,Math.floor(item/width)]);if(item===key(...startCell))break; }
  const points: number[][] = [start];
  for (const [x,z] of cells.slice(1,-1)) points.push([minX+x*CELL,start[1]+((minZ+z*CELL-start[2])/(end[2]-start[2]||1))*(end[1]-start[1]),minZ+z*CELL]);
  points.push(end);
  const smooth: number[][] = [points[0]];
  let index = 0;
  while (index < points.length-1) {
    let next = points.length-1;
    while (next > index+1 && !segmentClear(points[index],points[next],zones)) next--;
    smooth.push(points[next]);index=next;
  }
  return smooth as [number,number,number][];
}

export function planLocalRoute(start: PointOfInterest, end: PointOfInterest, overrides: SpaceRouteOverrides, waypoint?: PointOfInterest): LocalRouteResult {
  const straightDistance = distance3(start.position,end.position);
  if (start.spaceId !== end.spaceId || (waypoint && waypoint.spaceId !== start.spaceId)) return {status:'unavailable',path:[],straightDistance,walkingDistance:0,segments:0,reason:'Routes must stay within one reconstructed space.'};
  if (start.calibration !== 'calibrated' || end.calibration !== 'calibrated' || (waypoint && waypoint.calibration !== 'calibrated')) return {status:'unavailable',path:[],straightDistance,walkingDistance:0,segments:0,reason:'Calibrate the selected POI positions before routing.'};
  const hasOverrides = overrides.blockedZones.length > 0 || Boolean(waypoint) || overrides.waypoints.length > 0;
  if (!hasOverrides) return {status:'direct',path:[start.position,end.position],straightDistance,walkingDistance:straightDistance,segments:1,reason:'Direct route (obstacles not verified).'};
  const forced = [...overrides.waypoints.map(item=>item.position),...(waypoint?[waypoint.position]:[])];
  const anchors = [start.position,...forced,end.position];
  const path: [number,number,number][] = [];
  for (let i=0;i<anchors.length-1;i++) {
    const section=astar(anchors[i],anchors[i+1],overrides.blockedZones);
    if(!section)return {status:'unavailable',path:[],straightDistance,walkingDistance:0,segments:0,reason:'No route avoids the configured blocked zones. Review the obstacle overrides or endpoints.'};
    path.push(...(i?section.slice(1):section));
  }
  let walkingDistance=0;for(let i=1;i<path.length;i++)walkingDistance+=distance3(path[i-1],path[i]);
  return {status:'approximate',path,straightDistance,walkingDistance,segments:Math.max(0,path.length-1),reason:'Approximate route based on manual waypoints and blocked zones; other obstacles are not verified.'};
}
