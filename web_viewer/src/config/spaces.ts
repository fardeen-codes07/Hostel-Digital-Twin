export type SpaceId = 'room-626' | 'corridor-626' | 'room-822' | 'corridor-822' | 'yoga-hall' | 'yoga-corridor' | 'lift';
export type Space = { id: SpaceId; name: string; floor: number | 'common'; model: string; pointCloudModel: string; pointCount: number; dimensions: [number, number, number]; vertices: number; triangles: number; materials: number; textures: number; bounds: { min: [number, number, number]; max: [number, number, number] }; alignment: 'estimated/unverified'; sourceBytes: number; displayMultiplier?: number; displayGamma?: number; displayBrightness?: number };
export const spaces: Space[] = [
  { id:'room-626', name:'Room 626', floor:6, model:'/models/meshopt/floor_6_room_626.glb', pointCloudModel:'/models/point-clouds/room-626.glb',pointCount:991941, dimensions:[16.988,31.935,14.985], vertices:2305404, triangles:768836, materials:1,textures:1,bounds:{min:[-6.564,-14.83,-7.974],max:[10.424,17.106,7.01]},alignment:'estimated/unverified',sourceBytes:128825860 },
  { id:'corridor-626', name:'Corridor 626', floor:6, model:'/models/meshopt/floor_6_corridor_626.glb',pointCloudModel:'/models/point-clouds/corridor-626.glb',pointCount:480149, dimensions:[7.924,1.899,9.92],vertices:602501,triangles:695812,materials:2,textures:2,bounds:{min:[-2.228,-0.866,-3.072],max:[5.696,1.033,6.847]},alignment:'estimated/unverified',sourceBytes:21189160 },
  { id:'room-822',name:'Room 822',floor:8,model:'/models/meshopt/floor_8_room_822.glb',pointCloudModel:'/models/point-clouds/room-822.glb',pointCount:1290954,dimensions:[25.052,15.566,27.567],vertices:951625,triangles:1100275,materials:2,textures:2,bounds:{min:[-11.972,-7.43,-12.545],max:[13.08,8.136,15.022]},alignment:'estimated/unverified',sourceBytes:33831604},
  { id:'corridor-822',name:'Corridor 822',floor:8,model:'/models/meshopt/floor_8_corridor_822.glb',pointCloudModel:'/models/point-clouds/corridor-822.glb',pointCount:447954,dimensions:[12.188,2.915,9.291],vertices:597351,triangles:660435,materials:2,textures:2,bounds:{min:[-3.377,-1.07,-5.659],max:[8.811,1.844,3.632]},alignment:'estimated/unverified',sourceBytes:20112068},
  { id:'yoga-hall',name:'Yoga Hall',floor:15,model:'/models/meshopt/floor_15_yoga_hall.glb',pointCloudModel:'/models/point-clouds/yoga-hall.glb',pointCount:644713,dimensions:[20.953,14.678,25.191],vertices:531160,triangles:705219,materials:1,textures:1,bounds:{min:[-11.65,-7.191,-12.715],max:[9.303,7.486,12.476]},alignment:'estimated/unverified',sourceBytes:19087332},
  { id:'yoga-corridor',name:'Yoga Hall Corridor',floor:15,model:'/models/meshopt/floor_15_yoga_hall_corridor.glb',pointCloudModel:'/models/point-clouds/yoga-corridor.glb',pointCount:401323,dimensions:[8.532,1.953,11.157],vertices:534421,triangles:594823,materials:1,textures:1,bounds:{min:[-6.65,-0.899,-5.244],max:[1.882,1.054,5.913]},alignment:'estimated/unverified',sourceBytes:17827816},
  { id:'lift',name:'Lift',floor:'common',model:'/models/meshopt/lift.glb',pointCloudModel:'/models/point-clouds/lift.glb',pointCount:482718,dimensions:[3.043,3.072,3.367],vertices:298297,triangles:431875,materials:1,textures:1,bounds:{min:[-1.855,-1.235,-1.86],max:[1.188,1.837,1.507]},alignment:'estimated/unverified',sourceBytes:11149916,displayMultiplier:1,displayGamma:0.45,displayBrightness:0.3}
];
export const floors = [6,8,15] as const;
const externalModelBase = (import.meta.env.VITE_MODEL_BASE_URL ?? '').replace(/\/+$/, '');
export function resolveModelPath(path: string): string {
  if (!externalModelBase) return path;
  return `${externalModelBase}${path.startsWith('/') ? path : `/${path}`}`;
}
export function getSpacesForFloor(floor: number | 'common'): Space[] { return spaces.filter(space => space.floor === floor); }
export function getSpace(id: SpaceId): Space { const result=spaces.find(space=>space.id===id); if(!result) throw new Error(`Unknown space: ${id}`); return result; }

