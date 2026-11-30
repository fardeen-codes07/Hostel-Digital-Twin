import { create } from 'zustand';
import type { SpaceId } from '../config/spaces';
import type { CameraPose } from '../config/connections';

export type ViewMode = 'orbit' | 'first-person' | 'free-fly' | 'top-down' | 'dollhouse';
export type Representation = 'surface' | 'rgb-mesh' | 'rgb-cloud';
export type RenderQuality = 'performance' | 'balanced' | 'high';
export type PointOfInterest = {
  id: string;
  spaceId: SpaceId;
  name: string;
  description: string;
  category: 'custom' | 'entrance' | 'lift' | 'landmark';
  position: [number, number, number];
  visibility: boolean;
  calibration: 'estimated' | 'calibrated';
};
export type NavigationHistoryEntry = {
  connectionId: string;
  from: SpaceId;
  to: SpaceId;
  fromPose: CameraPose;
  toPose: CameraPose;
};

const preferencesKey = 'hostel-twin-viewer-settings-v1';
type Preferences = { quality: RenderQuality; lighting: number; cameraSensitivity: number; pointerLock: boolean; walkSpeed: number; debug: boolean; minimap: boolean };
function readPreferences(): Preferences {
  const defaults: Preferences = { quality: 'balanced', lighting: 1, cameraSensitivity: 1, pointerLock: true, walkSpeed: 1, debug: false, minimap: true };
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? '{}') as Partial<Preferences>;
    return {
      quality: ['performance', 'balanced', 'high'].includes(saved.quality ?? '') ? saved.quality! : defaults.quality,
      lighting: typeof saved.lighting === 'number' && Number.isFinite(saved.lighting) ? Math.max(0.5, Math.min(1.5, saved.lighting)) : defaults.lighting,
      cameraSensitivity: typeof saved.cameraSensitivity === 'number' && Number.isFinite(saved.cameraSensitivity) ? Math.max(0.5, Math.min(2.5, saved.cameraSensitivity)) : defaults.cameraSensitivity,
      pointerLock: typeof saved.pointerLock === 'boolean' ? saved.pointerLock : defaults.pointerLock,
      walkSpeed: typeof saved.walkSpeed === 'number' && Number.isFinite(saved.walkSpeed) ? Math.max(0.5, Math.min(2, saved.walkSpeed)) : defaults.walkSpeed,
      debug: typeof saved.debug === 'boolean' ? saved.debug : defaults.debug,
      minimap: typeof saved.minimap === 'boolean' ? saved.minimap : defaults.minimap,
    };
  } catch { return defaults; }
}

type TwinState = {
  cameraPosition: [number, number, number];
  cameraYaw: number;
  cameraPitch: number;
  pendingSpawn: { spaceId: SpaceId; pose: CameraPose } | null;
  navigationHistory: NavigationHistoryEntry[];
  setCameraPose: (position: [number, number, number], yaw: number, pitch?: number) => void;
  setPendingSpawn: (spaceId: SpaceId, pose: CameraPose) => void;
  clearPendingSpawn: () => void;
  pushNavigationHistory: (entry: NavigationHistoryEntry) => void;
  popNavigationHistory: () => NavigationHistoryEntry | null;
  clearNavigationHistory: () => void;
  routePoints: [number, number, number][];
  setRoutePoints: (points: [number, number, number][]) => void;
  spaceId: SpaceId;
  mode: ViewMode;
  representation: Representation;
  debug: boolean;
  minimap: boolean;
  calibration: boolean;
  zoom: number;
  notification: string;
  points: PointOfInterest[];
  focusedPoint: string | null;
  quality: RenderQuality;
  lighting: number;
  cameraSensitivity: number;
  pointerLock: boolean;
  walkSpeed: number;
  setSpace: (id: SpaceId) => void;
  setMode: (mode: ViewMode) => void;
  setRepresentation: (representation: Representation) => void;
  setDebug: (value: boolean) => void;
  setMinimap: (value: boolean) => void;
  setCalibration: (value: boolean) => void;
  setZoom: (value: number) => void;
  setPoints: (points: PointOfInterest[]) => void;
  focusPoint: (id: string | null) => void;
  notify: (message: string) => void;
  setQuality: (quality: RenderQuality) => void;
  setLighting: (lighting: number) => void;
  setCameraSensitivity: (sensitivity: number) => void;
  setPointerLock: (value: boolean) => void;
  setWalkSpeed: (value: number) => void;
};

export const useTwinStore = create<TwinState>(set => ({
  cameraPosition: [0, 0, 0], cameraYaw: 0, cameraPitch: 0, pendingSpawn: null, navigationHistory: [],
  setCameraPose: (cameraPosition, cameraYaw, cameraPitch = 0) => set({ cameraPosition, cameraYaw, cameraPitch }),
  setPendingSpawn: (spaceId, pose) => set({ pendingSpawn: { spaceId, pose } }),
  clearPendingSpawn: () => set({ pendingSpawn: null }),
  pushNavigationHistory: entry => set(state => ({ navigationHistory: [...state.navigationHistory, entry] })),
  popNavigationHistory: () => { let entry: NavigationHistoryEntry | null = null; set(state => { entry = state.navigationHistory.at(-1) ?? null; return { navigationHistory: entry ? state.navigationHistory.slice(0,-1) : state.navigationHistory }; }); return entry; },
  clearNavigationHistory: () => set({ navigationHistory: [] }),
  routePoints: [], setRoutePoints: routePoints => set({ routePoints }),
  spaceId: 'room-626', mode: 'orbit', representation: 'surface', calibration: false, zoom: 1,
  notification: '', points: [], focusedPoint: null,
  ...readPreferences(),
  setSpace: spaceId => set({ spaceId, notification: '' }),
  setMode: mode => set({ mode }),
  setRepresentation: representation => set({ representation }),
  setDebug: debug => set({ debug }),
  setMinimap: minimap => set({ minimap }),
  setCalibration: calibration => set({ calibration }),
  setZoom: zoom => set({ zoom }),
  setPoints: points => set({ points }),
  focusPoint: focusedPoint => set({ focusedPoint }),
  notify: notification => set({ notification }),
  setQuality: quality => set({ quality }),
  setLighting: lighting => set({ lighting: Math.max(0.5, Math.min(1.5, lighting)) }),
  setCameraSensitivity: cameraSensitivity => set({ cameraSensitivity: Math.max(0.5, Math.min(2.5, cameraSensitivity)) }),
  setPointerLock: pointerLock => set({ pointerLock }),
  setWalkSpeed: walkSpeed => set({ walkSpeed: Math.max(0.5, Math.min(2, walkSpeed)) }),
}));
